import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { ABSCHNITTE, istAbschnitt, istVersandArt, VERSAND_STANDARD } from "@/lib/bericht-regeln";
import type { BerichtEinstellungen } from "@/lib/bericht-typen";

export const EINSTELLUNG_SCHLUESSEL = "bericht_einstellungen";

/** Einstellungen des Wochenberichts (Zeitpunkt des Entwurfs, Empfänger:innen, sichtbare Abschnitte). Fehlt etwas, gilt der Standard. */
export async function berichtEinstellungen(): Promise<BerichtEinstellungen> {
  const [r] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, EINSTELLUNG_SCHLUESSEL));
  const w = (r?.w ?? {}) as { versand?: unknown; empfaengerIds?: unknown; abschnitte?: unknown };
  return {
    versand: istVersandArt(w.versand) ? w.versand : VERSAND_STANDARD,
    empfaengerIds: Array.isArray(w.empfaengerIds) ? w.empfaengerIds.filter((x): x is string => typeof x === "string") : null,
    abschnitte: Array.isArray(w.abschnitte) ? w.abschnitte.filter(istAbschnitt) : [...ABSCHNITTE],
  };
}

export async function berichtEinstellungenSpeichern(e: BerichtEinstellungen): Promise<void> {
  const wert = { versand: e.versand, empfaengerIds: e.empfaengerIds, abschnitte: e.abschnitte };
  await db().insert(einstellung).values({ schluessel: EINSTELLUNG_SCHLUESSEL, wertJson: wert }).onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: wert, geaendertAm: new Date() } });
}
