import "server-only";
import { eq } from "drizzle-orm";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { wienerTag } from "@/lib/datum";
import { meldungenLesen, preppedEingerichtet, type Handelnder } from "@/lib/integrationen/prepped";
import { fristAlarm, fristStand } from "@/lib/meldungen-regeln";
import { einmalMelden, kontenMitRecht } from "@/lib/prepped-abgleich";
import { meldungenSchema } from "@/lib/prepped-vertrag";
import { mitSpeicher } from "@/lib/zahlen/speicher";
import { db } from "@/lib/db";
import { meldungBearbeitung } from "@/lib/db/schema";
import { MELDUNGEN_SCHLUESSEL } from "./lesen";
import { zeileSicherstellen } from "./schreiben";

/**
 * Worker-Job „bereiche-abgleich“, Teil Meldungen (alle 5 Minuten, tut nichts ohne Prepped-Schlüssel):
 * holt die Meldungen frisch (Zwischenspeicher für die Seite), legt für neue den Verweis in `meldung_bearbeitung` an und löst die
 * 24-Stunden-Alarme aus: weniger als 4 Stunden vor Fristende und bei Überschreitung, je Meldung nur EINMAL (Merkzettel `prepped_alarm`).
 * Empfänger: alle mit Recht „Meldungen“ (voll). Eine schon im HQ entschiedene Meldung löst keinen Alarm aus.
 */
const SYSTEM: Handelnder = { id: "hq-worker", rolle: "System" };

export async function meldungenAbgleichen(jetzt: Date = new Date()): Promise<{ meldungen: number; alarme: number }> {
  if (!preppedEingerichtet()) return { meldungen: 0, alarme: 0 };
  const q = await mitSpeicher(MELDUNGEN_SCHLUESSEL, meldungenSchema, () => meldungenLesen(SYSTEM), { erzwingen: true, jetzt });
  if (q.zustand !== "ok") return { meldungen: 0, alarme: 0 };
  const bearb = await db().select({ ref: meldungBearbeitung.preppedMeldungRef, entscheidung: meldungBearbeitung.entscheidung }).from(meldungBearbeitung).where(eq(meldungBearbeitung.installation, aktiveInstallation()));
  const entschieden = new Set(bearb.filter((b) => b.entscheidung).map((b) => b.ref));
  let alarme = 0;
  let empf: string[] | null = null;
  for (const m of q.daten.meldungen) {
    await zeileSicherstellen(m);
    if (m.status === "entschieden" || entschieden.has(m.id)) continue;
    const a = fristAlarm(m.nummer, fristStand(m.gemeldetAm, false, jetzt).stufe);
    if (!a) continue;
    empf ??= await kontenMitRecht("meldungen", "schreiben", jetzt);
    if (await einmalMelden(a.schluessel, wienerTag(new Date(m.gemeldetAm)) + "|" + m.id, empf, a.text, "/meldungen")) alarme++;
  }
  return { meldungen: q.daten.meldungen.length, alarme };
}
