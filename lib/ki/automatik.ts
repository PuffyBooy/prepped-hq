import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, kiAktion } from "@/lib/db/schema";
import { autoAktion, autoAusWert, type AutoStufe, STANDARD_AUTO } from "./automatik-regeln";
import { einstellungSetzen } from "./einstellungen";

/** Automatik-Einstellungen: je Person und Aktion in `einstellung` (`ki_auto:<konto>`), Pause für alle (`ki_pause`) */

const schluessel = (kontoId: string) => `ki_auto:${kontoId}`;

export async function autoStufenLesen(kontoId: string): Promise<Record<string, AutoStufe>> {
  const [e] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, schluessel(kontoId)));
  return autoAusWert(e?.w);
}

export const autoStufeVon = (karte: Record<string, AutoStufe>, werkzeug: string): AutoStufe => karte[werkzeug] ?? (autoAktion(werkzeug)?.immerAuto ? "auto" : STANDARD_AUTO);

export async function autoStufeSpeichern(kontoId: string, werkzeug: string, stufe: AutoStufe): Promise<void> {
  const jetzt = await autoStufenLesen(kontoId);
  await einstellungSetzen(schluessel(kontoId), { ...jetzt, [werkzeug]: stufe });
}

export async function autoStufenSpeichern(kontoId: string, neu: Record<string, AutoStufe>): Promise<void> {
  await einstellungSetzen(schluessel(kontoId), neu);
}

export async function pauseLesen(): Promise<boolean> {
  const [e] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, "ki_pause"));
  return e?.w === true;
}

export async function pauseSpeichern(an: boolean): Promise<void> {
  await einstellungSetzen("ki_pause", an);
}

/** Wie viele automatische Änderungen hat die KI dieser Person in der letzten Stunde gemacht? (für die Bremse) */
export async function autoAnzahlLetzteStunde(kontoId: string, jetzt: Date): Promise<number> {
  const seit = new Date(jetzt.getTime() - 3_600_000);
  const [r] = await db().select({ n: sql<number>`count(*)::int` }).from(kiAktion).where(and(eq(kiAktion.kontoId, kontoId), eq(kiAktion.art, "schreiben"), gt(kiAktion.erstelltAm, seit)));
  return r?.n ?? 0;
}
