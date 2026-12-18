import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { and, count, eq, isNull } from "drizzle-orm";
import { dateinameBereinigen, MAX_DATEI_BYTES, MAX_OFFENE_UPLOADS } from "@/lib/chat-regeln";
import { db } from "@/lib/db";
import { anhang } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { dateiPfad as absolut } from "./dateien-platte";
import { kanalZugang, KEIN_KANAL, schreibenOderFehler } from "./zugriff";

export { dateiWurzel, dateienLoeschen, verwaisteUploadsRaeumen } from "./dateien-platte";

/**
 * Dateien an Chat-Nachrichten (docs/ARCHITEKTUR.md, „Dateien“): Das Volume `hq-dateien` (HQ_DATEIEN) hält die Datei unter
 * einem zufälligen Namen, die Tabelle `anhang` den echten Namen. Ausgeliefert wird nur über api/dateien/[id] mit
 * Rechte-Prüfung. Der Pfad kommt immer aus der Datenbank und wird vor jedem Zugriff geprüft (kein „../“).
 */

/** Bildtyp an den ersten Bytes erkennen (dem Typ aus dem Browser traut man nicht). null = kein erlaubtes Bild. */
export function bildTypErkennen(b: Uint8Array): string | null {
  const gleich = (start: number, bytes: number[]) => bytes.every((x, i) => b[start + i] === x);
  if (gleich(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (gleich(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (gleich(0, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (gleich(0, [0x52, 0x49, 0x46, 0x46]) && gleich(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  return null;
}

/** Datei hochladen (noch an keiner Nachricht; sie wird erst mit dem Senden verknüpft) */
export async function hochladen(z: Zugriff, kanalId: string, datei: { name: string; groesse: number; bytes: Uint8Array }): Promise<{ id: string; name: string; groesse: number; bild: boolean }> {
  const zug = await kanalZugang(z, kanalId);
  schreibenOderFehler(zug, z);
  if (datei.groesse <= 0) throw new Eingabefehler("Die Datei ist leer.");
  if (datei.groesse > MAX_DATEI_BYTES) throw new Eingabefehler("Die Datei ist größer als 50 MB.");
  const [offen] = await db().select({ n: count() }).from(anhang).where(and(eq(anhang.hochgeladenVon, z.konto.id), isNull(anhang.nachrichtId)));
  if ((offen?.n ?? 0) >= MAX_OFFENE_UPLOADS) throw new Eingabefehler("Du hast zu viele Dateien hochgeladen, die noch nicht gesendet sind. Sende zuerst eine Nachricht.");

  const mime = bildTypErkennen(datei.bytes) ?? "application/octet-stream";
  const jetzt = new Date();
  const pfad = `chat/${jetzt.getUTCFullYear()}/${String(jetzt.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(16).toString("hex")}`;
  const ziel = absolut(pfad);
  await mkdir(dirname(ziel), { recursive: true });
  await writeFile(ziel, datei.bytes, { flag: "wx", mode: 0o640 });
  try {
    const [neu] = await db()
      .insert(anhang)
      .values({ kanalId, hochgeladenVon: z.konto.id, name: dateinameBereinigen(datei.name), mime, groesse: datei.groesse, pfad })
      .returning({ id: anhang.id, name: anhang.name, groesse: anhang.groesse });
    if (!neu) throw new Error("Datei wurde nicht gespeichert.");
    return { ...neu, bild: mime !== "application/octet-stream" };
  } catch (fehler) {
    await unlink(ziel).catch(() => {});
    throw fehler;
  }
}

/**
 * Eine Datei zum Ausliefern. Erlaubt ist sie, wenn die Person im Kanal der Nachricht Mitglied ist (Recht „Chat“).
 * Eine noch nicht gesendete Datei sieht nur, wer sie hochgeladen hat. Gelöschte Nachrichten haben keine Dateien mehr.
 */
export async function dateiLesen(z: Zugriff, id: string): Promise<{ name: string; mime: string; inhalt: Buffer }> {
  const [a] = await db()
    .select({ kanalId: anhang.kanalId, name: anhang.name, mime: anhang.mime, pfad: anhang.pfad, von: anhang.hochgeladenVon, nachrichtId: anhang.nachrichtId })
    .from(anhang)
    .where(eq(anhang.id, id));
  if (!a) throw new KeinZugriffFehler(KEIN_KANAL);
  if (a.nachrichtId === null) {
    if (a.von !== z.konto.id) throw new KeinZugriffFehler(KEIN_KANAL);
  }
  await kanalZugang(z, a.kanalId);
  try {
    return { name: a.name, mime: a.mime, inhalt: await readFile(absolut(a.pfad)) };
  } catch {
    throw new KeinZugriffFehler("Diese Datei ist nicht mehr da.");
  }
}
