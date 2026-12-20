import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { STOERUNG_ARTEN, STOERUNG_ZIELE } from "@/lib/serverstatus-regeln";

/**
 * Störungsbanner VORBEREITEN (docs/PLAN.md, Etappe 6): Der Text liegt als Entwurf im HQ. Veröffentlichen geht bewusst noch nicht:
 * Die Aktion „Banner setzen“ gibt es in der Prepped-Schnittstelle erst, wenn Alex sie freischaltet („Freigabe nötig“, docs/ARCHITEKTUR.md);
 * bis dahin setzt man den Banner im Prepped-Admin.
 */
export const entwurfEingabe = z.object({
  art: z.enum(Object.keys(STOERUNG_ARTEN) as [string, ...string[]]),
  ziel: z.enum(Object.keys(STOERUNG_ZIELE) as [string, ...string[]]),
  text: z.string().trim().min(5, "Bitte schreibe mindestens einen kurzen Satz.").max(300, "Höchstens 300 Zeichen."),
});

export async function entwurfSpeichern(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "server", "schreiben");
  const p = entwurfEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  await db().insert(einstellung).values({ schluessel: "stoerung_entwurf", wertJson: p.data }).onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: p.data, geaendertAm: new Date() } });
  await protokolliere(z.akteur, "Störungsbanner-Entwurf gespeichert", `${STOERUNG_ARTEN[p.data.art as keyof typeof STOERUNG_ARTEN]}, ${STOERUNG_ZIELE[p.data.ziel as keyof typeof STOERUNG_ZIELE]}`, "prepped");
}
