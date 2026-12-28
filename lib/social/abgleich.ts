import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialKanalPost, socialPost } from "@/lib/db/schema";
import { BufferFehler } from "@/lib/integrationen/buffer";
import { ausgangErreichbar, ausgangStatus } from "./ausgang";
import { kennzahlenLesen, LEERE_KENNZAHLEN, nummerText } from "@/lib/social-regeln";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { protokolliere, SYSTEM } from "@/lib/protokoll";

/**
 * Worker: Status der bei Buffer geplanten Posts nachfragen (veröffentlicht? Fehler?) und Summen übernehmen. Liest nur, sendet nie
 * einen Post. Tut nichts ohne BUFFER_TOKEN. Ein Fehler bei einem Post stoppt die anderen nicht.
 */
export async function socialAbgleichen(): Promise<{ geprueft: number; veroeffentlicht: number; fehler: number }> {
  const erg = { geprueft: 0, veroeffentlicht: 0, fehler: 0 };
  const offen = await db().select().from(socialKanalPost).where(and(eq(socialKanalPost.status, "geplant"), isNotNull(socialKanalPost.bufferId)));
  const betroffen = new Set<string>();
  for (const k of offen) {
    if (!(await ausgangErreichbar(k.bufferId as string))) continue;
    erg.geprueft += 1;
    try {
      const s = await ausgangStatus(k.bufferId as string);
      if (s.status === "veroeffentlicht") {
        const alt = kennzahlenLesen(k.kennzahlenJson) ?? LEERE_KENNZAHLEN;
        const neu = { ...alt, ...(s.kennzahlen ?? {}) };
        await db().update(socialKanalPost).set({ status: "veroeffentlicht", veroeffentlichtAm: new Date(), kennzahlenJson: JSON.stringify(neu) }).where(eq(socialKanalPost.id, k.id));
        erg.veroeffentlicht += 1;
        betroffen.add(k.postId);
      } else if (s.status === "fehler") {
        await db().update(socialKanalPost).set({ status: "fehler", fehler: s.fehler ?? "Der Kanal meldet einen Fehler." }).where(eq(socialKanalPost.id, k.id));
        erg.fehler += 1;
        betroffen.add(k.postId);
      }
    } catch (f) {
      if (!(f instanceof BufferFehler)) throw f;
      erg.fehler += 1;
    }
  }
  for (const id of betroffen) {
    const ks = await db().select({ status: socialKanalPost.status }).from(socialKanalPost).where(eq(socialKanalPost.postId, id));
    const [p] = await db().select().from(socialPost).where(eq(socialPost.id, id));
    if (!p) continue;
    if (ks.length > 0 && ks.every((k) => k.status === "veroeffentlicht")) {
      await db().update(socialPost).set({ status: "veroeffentlicht", geaendertAm: new Date() }).where(eq(socialPost.id, id));
      await protokolliere(SYSTEM, "Social-Post veröffentlicht", `${nummerText(p.nummer)} ${p.titel}`, "social");
    } else if (ks.some((k) => k.status === "fehler") && p.zustId) {
      await benachrichtige(p.zustId, { art: "social", text: `Beim Veröffentlichen gab es einen Fehler bei „${p.titel}“ (${nummerText(p.nummer)}).`, link: `/social?post=${id}` });
    }
  }
  return erg;
}
