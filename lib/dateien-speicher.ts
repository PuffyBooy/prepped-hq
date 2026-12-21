import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, stat, writeFile, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { bildTypErkennen } from "@/lib/chat/dateien";
import { dateiPfad } from "@/lib/chat/dateien-platte";
import { Eingabefehler } from "@/lib/team/fehler";
import { groesseGrenzeText, MAX_DATEI_BYTES, MAX_VIDEO_BYTES } from "@/lib/social-regeln";

/**
 * Dateien von Social Media (Grafiken zu Posts) und Marken-Ordner (Fotos, Videos) im Volume `hq-dateien` (HQ_DATEIEN).
 * Wie Chat-Anhänge: Die Datei liegt unter einem zufälligen Namen, der echte Name steht in der Datenbank, ausgeliefert wird nur
 * über api/medien mit Rechte-Prüfung. Erlaubt sind nur Bilder und Videos, erkannt an den ersten Bytes (dem Namen und dem Typ
 * aus dem Browser traut man nicht). Kein SVG (könnte Skripte enthalten).
 */

export type MedienBereich = "social" | "marke";

/** Typ an den ersten Bytes erkennen: Bild (PNG, JPEG, GIF, WebP) oder Video (MP4/MOV, WebM). null = nicht erlaubt. */
export function medienTypErkennen(b: Uint8Array): { mime: string; art: "foto" | "video" } | null {
  const bild = bildTypErkennen(b);
  if (bild) return { mime: bild, art: "foto" };
  const gleich = (start: number, bytes: number[]) => bytes.every((x, i) => b[start + i] === x);
  if (gleich(4, [0x66, 0x74, 0x79, 0x70])) return { mime: "video/mp4", art: "video" };
  if (gleich(0, [0x1a, 0x45, 0xdf, 0xa3])) return { mime: "video/webm", art: "video" };
  return null;
}

export const NUR_BILD_VIDEO = "Erlaubt sind nur Bilder (PNG, JPEG, GIF, WebP) und Videos (MP4, WebM).";

export async function medienSpeichern(bereich: MedienBereich, datei: { groesse: number; bytes: Uint8Array }): Promise<{ pfad: string; mime: string; art: "foto" | "video" }> {
  if (datei.groesse <= 0) throw new Eingabefehler("Die Datei ist leer.");
  const typ = medienTypErkennen(datei.bytes);
  if (!typ) throw new Eingabefehler(NUR_BILD_VIDEO);
  // Videos im Marken-Ordner dürfen größer sein (Videodatenbank), Bilder und Social-Anhänge bleiben bei 50 MB
  const grenze = typ.art === "video" && bereich === "marke" ? MAX_VIDEO_BYTES : MAX_DATEI_BYTES;
  if (datei.groesse > grenze) throw new Eingabefehler(`Die Datei ist größer als ${groesseGrenzeText(typ.art === "video" && bereich === "marke" ? "video" : "foto")}.`);
  const jetzt = new Date();
  const pfad = `${bereich}/${jetzt.getUTCFullYear()}/${String(jetzt.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(16).toString("hex")}`;
  const ziel = dateiPfad(pfad);
  await mkdir(dirname(ziel), { recursive: true });
  await writeFile(ziel, datei.bytes, { flag: "wx", mode: 0o640 });
  return { pfad, ...typ };
}

/** Absoluter Pfad und Größe für das Ausliefern in Stücken (Range), ohne die ganze Datei in den Speicher zu laden */
export async function medienOeffnen(pfad: string): Promise<{ abs: string; groesse: number }> {
  const abs = dateiPfad(pfad);
  return { abs, groesse: (await stat(abs)).size };
}

export async function medienLesen(pfad: string): Promise<Buffer> {
  return readFile(dateiPfad(pfad));
}

export async function medienLoeschen(pfade: string[]): Promise<void> {
  for (const p of pfade) await unlink(dateiPfad(p)).catch(() => {});
}
