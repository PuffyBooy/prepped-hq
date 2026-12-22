import "server-only";
import { randomBytes } from "node:crypto";
import { copyFile, mkdir, open, readFile, stat, writeFile, unlink } from "node:fs/promises";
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

/**
 * Ein Video aus einem Datenstrom auf die Platte schreiben (ohne die ganze Datei in den Speicher zu laden). Der Typ wird an den ersten Bytes
 * erkannt, das Größenlimit gilt während des Schreibens (bei Überschreitung wird die halbe Datei sofort gelöscht).
 */
export async function medienVideoStromSpeichern(strom: ReadableStream<Uint8Array>, maxBytes: number): Promise<{ pfad: string; mime: string; art: "video"; groesse: number }> {
  const leser = strom.getReader();
  let kopf: Uint8Array = new Uint8Array(0);
  const vorne: Uint8Array[] = [];
  let ende = false;
  while (kopf.length < 16 && !ende) {
    const r = await leser.read();
    if (r.done) { ende = true; break; }
    vorne.push(r.value);
    kopf = Buffer.concat(vorne);
  }
  if (kopf.length === 0) throw new Eingabefehler("Die Datei ist leer.");
  const typ = medienTypErkennen(kopf);
  if (!typ || typ.art !== "video") throw new Eingabefehler("Das ist kein Video (MP4 oder WebM).");
  const jetzt = new Date();
  const pfad = `marke/${jetzt.getUTCFullYear()}/${String(jetzt.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(16).toString("hex")}`;
  const ziel = dateiPfad(pfad);
  await mkdir(dirname(ziel), { recursive: true });
  const datei = await open(ziel, "wx", 0o640);
  let groesse = 0;
  try {
    const schreibe = async (b: Uint8Array) => {
      groesse += b.length;
      if (groesse > maxBytes) throw new Eingabefehler(`Die Datei ist größer als ${groesseGrenzeText("video")}.`);
      await datei.write(b);
    };
    for (const b of vorne) await schreibe(b);
    while (!ende) {
      const r = await leser.read();
      if (r.done) break;
      await schreibe(r.value);
    }
  } catch (f) {
    await datei.close().catch(() => {});
    await unlink(ziel).catch(() => {});
    throw f;
  }
  await datei.close();
  return { pfad, mime: typ.mime, art: "video", groesse };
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

/** Eine vorhandene Datei (zum Beispiel ein Video der Videodatenbank) als eigene Kopie in einen Bereich legen, damit sie unabhängig vom Original bleibt */
export async function medienKopieren(pfad: string, bereich: MedienBereich): Promise<{ pfad: string }> {
  const jetzt = new Date();
  const neu = `${bereich}/${jetzt.getUTCFullYear()}/${String(jetzt.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(16).toString("hex")}`;
  const ziel = dateiPfad(neu);
  await mkdir(dirname(ziel), { recursive: true });
  await copyFile(dateiPfad(pfad), ziel);
  return { pfad: neu };
}
