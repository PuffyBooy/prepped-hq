import { unlink } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { and, isNull, lt } from "drizzle-orm";
import { istSichererDateipfad } from "@/lib/chat-regeln";
import { db } from "@/lib/db";
import { anhang } from "@/lib/db/schema";

/**
 * Dateien auf dem Volume `hq-dateien` (HQ_DATEIEN): Pfad-Prüfung, Löschen, Aufräumen. Bewusst OHNE `server-only` und
 * ohne Rechte-Code, damit der Worker (scripts/worker.ts, läuft mit tsx) sie benutzen kann. Rechte prüft lib/chat/dateien.ts.
 */

export const dateiWurzel = (): string => resolve(process.env.HQ_DATEIEN || join(process.cwd(), "dateien"));

/** Absoluter Pfad zu einer Datei; wirft, wenn der Pfad nicht der erwarteten Form entspricht oder aus dem Ordner herausführt */
export function dateiPfad(pfad: string): string {
  if (!istSichererDateipfad(pfad)) throw new Error("Ungültiger Dateipfad.");
  const wurzel = dateiWurzel();
  const ziel = resolve(wurzel, pfad);
  if (!ziel.startsWith(wurzel + sep)) throw new Error("Ungültiger Dateipfad.");
  return ziel;
}

/** Dateien von der Platte löschen (dass eine Datei schon fehlt, ist unwichtig) */
export async function dateienLoeschen(pfade: string[]): Promise<void> {
  for (const p of pfade) await unlink(dateiPfad(p)).catch(() => {});
}

/** Worker: Uploads, die nie gesendet wurden und älter als 24 Stunden sind, wegräumen (Zeile und Datei) */
export async function verwaisteUploadsRaeumen(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - 24 * 60 * 60 * 1000);
  const alt = await db().delete(anhang).where(and(isNull(anhang.nachrichtId), lt(anhang.erstelltAm, grenze))).returning({ pfad: anhang.pfad });
  await dateienLoeschen(alt.map((a) => a.pfad));
  return alt.length;
}
