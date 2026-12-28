import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { benachrichtigung, konto, markeDatei } from "@/lib/db/schema";
import { wienerStunde } from "@/lib/heute-regeln";
import { darf, zugriffFuerKonto } from "@/lib/rechte";
import { videoVorrat, videoVorratZaehlen } from "@/lib/social-regeln";

/** Aktueller Vorrat der Videodatenbank (nur Zahlen, keine Inhalte) */
export async function videoVorratLesen() {
  const z = videoVorratZaehlen(await db().select({ art: markeDatei.art, videoStatus: markeDatei.videoStatus, freigabe: markeDatei.freigabe, dateiGeloeschtAm: markeDatei.dateiGeloeschtAm }).from(markeDatei).where(and(eq(markeDatei.art, "video"), eq(markeDatei.videoStatus, "bereit"))));
  return { ...z, ...videoVorrat(z.bereit, z.wartend) };
}

/**
 * Worker-Job „video-vorrat“: Wird der Vorrat knapp oder leer, bekommen alle aktiven Personen, die im Marken-Ordner schreiben dürfen
 * (Social-Team und Owner), eine Benachrichtigung. Höchstens eine je Person und 20 Stunden (Abfrage der letzten Meldung der Art
 * `video-vorrat`), nicht vor 7:00 Wiener Zeit. Idempotent. Gibt zurück, wie viele Benachrichtigungen verschickt wurden.
 */
export async function videoVorratMelden(jetzt: Date = new Date()): Promise<number> {
  if (wienerStunde(jetzt) < 7) return 0;
  const v = await videoVorratLesen();
  if (v.stufe === "ok") return 0;
  const seit = new Date(jetzt.getTime() - 20 * 60 * 60 * 1000);
  const personen = await db().select({ id: konto.id }).from(konto).where(eq(konto.status, "aktiv"));
  let n = 0;
  for (const p of personen) {
    const z = await zugriffFuerKonto(p.id, jetzt, { ohneErklaerung: true });
    if (!z || !darf(z, "marke", "schreiben")) continue;
    const [schon] = await db().select({ id: benachrichtigung.id }).from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, p.id), eq(benachrichtigung.art, "video-vorrat"), gte(benachrichtigung.erstelltAm, seit))).limit(1);
    if (schon) continue;
    await benachrichtige(p.id, { art: "video-vorrat", text: v.text, link: "/marke?tab=videos" });
    n++;
  }
  return n;
}
