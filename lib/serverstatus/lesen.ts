import "server-only";
import { aktiveInstallation, installationFinden } from "@/lib/integrationen/installationen";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, job } from "@/lib/db/schema";
import { serverLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { serverSchema, type ServerStatus } from "@/lib/prepped-vertrag";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { STOERUNG_ARTEN, STOERUNG_ZIELE, type StoerungEntwurf } from "@/lib/serverstatus-regeln";
import { mitSpeicher, type Quelle } from "@/lib/zahlen/speicher";

/**
 * Daten der Seite „Server & Status“ (Recht „Server“). Zwei Quellen, nichts erfunden:
 * 1. Prepped (Schnittstelle, `GET /server`): Installationen, Auslastung, Container, Auto-Update-Läufe, Backups von Prepped.
 * 2. HQ selbst: die eigene Datenbank (Antwortzeit), gescheiterte Hintergrund-Jobs, `backups/.update-status` (schreibt
 *    scripts/deploy.sh) und die Sicherungsdateien in `backups/` (nur Name, Größe, Zeit; docker-compose.yml bindet den Ordner schreibgeschützt ein).
 * Fehlt eine Quelle, steht dort ein ruhiger Hinweis.
 */

export type HqStatus = {
  datenbank: { ok: boolean; antwortMs: number | null };
  jobsGescheitert: number;
  update: { zeit: string | null; ok: boolean; commit: string; dauerSek: number | null; text: string } | null;
  backup: { zeit: string; groesseMb: number; anzahl: number } | null;
  worker: { zuletzt: string | null };
};


export type ServerDaten = {
  darfSchreiben: boolean;
  prepped: Quelle<ServerStatus>;
  hq: HqStatus;
  entwurf: StoerungEntwurf | null;
  adminUrl: string;
};

export const backupOrdner = (env: NodeJS.ProcessEnv = process.env): string => env.HQ_BACKUPS?.trim() || join(process.cwd(), "backups");
export const preppedAdminUrl = (env: NodeJS.ProcessEnv = process.env): string => installationFinden(aktiveInstallation(), env)?.adminUrl ?? "https://prepped.at/admin";

/** `.update-status` besteht aus Zeilen SCHLUESSEL=Wert (ZEIT, OK, COMMIT, DAUER, TEXT), geschrieben von scripts/deploy.sh */
export function updateStatusParsen(text: string): HqStatus["update"] {
  const w: Record<string, string> = {};
  for (const zeile of text.split("\n")) {
    const i = zeile.indexOf("=");
    if (i > 0) w[zeile.slice(0, i).trim()] = zeile.slice(i + 1).trim();
  }
  if (!w.ZEIT && !w.OK) return null;
  const zeit = w.ZEIT && !Number.isNaN(Date.parse(w.ZEIT)) ? new Date(w.ZEIT).toISOString() : null;
  const dauer = Number(w.DAUER);
  return { zeit, ok: w.OK === "1", commit: (w.COMMIT ?? "").slice(0, 40), dauerSek: Number.isFinite(dauer) && w.DAUER !== "" ? dauer : null, text: (w.TEXT ?? "").slice(0, 300) };
}

async function updateStatus(ordner: string): Promise<HqStatus["update"]> {
  try { return updateStatusParsen(await readFile(join(ordner, ".update-status"), "utf8")); } catch { return null; }
}

async function letztesBackup(ordner: string): Promise<HqStatus["backup"]> {
  try {
    const namen = (await readdir(ordner)).filter((n) => /^db_.*\.dump\.enc$/.test(n));
    if (namen.length === 0) return null;
    const infos = await Promise.all(namen.map(async (n) => ({ n, s: await stat(join(ordner, n)) })));
    infos.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs);
    const neu = infos[0]!;
    return { zeit: neu.s.mtime.toISOString(), groesseMb: Math.round((neu.s.size / 1024 / 1024) * 10) / 10, anzahl: infos.length };
  } catch { return null; }
}

export async function hqStatus(jetzt: Date = new Date(), env: NodeJS.ProcessEnv = process.env): Promise<HqStatus> {
  let dbOk = false;
  let ms: number | null = null;
  const t0 = Date.now();
  try { await db().execute(sql`select 1`); dbOk = true; ms = Date.now() - t0; } catch { /* Datenbank nicht erreichbar */ }
  let gescheitert = 0;
  let zuletzt: string | null = null;
  if (dbOk) {
    const seit = new Date(jetzt.getTime() - 7 * 86_400_000);
    const [n] = await db().select({ n: count() }).from(job).where(and(eq(job.status, "fehler"), gt(job.geaendertAm, seit)));
    gescheitert = n?.n ?? 0;
    const [l] = await db().select({ z: sql<Date | null>`max(${job.geaendertAm})` }).from(job);
    zuletzt = l?.z ? new Date(l.z).toISOString() : null;
  }
  const ordner = backupOrdner(env);
  const [update, backup] = await Promise.all([updateStatus(ordner), letztesBackup(ordner)]);
  return { datenbank: { ok: dbOk, antwortMs: ms }, jobsGescheitert: gescheitert, update, backup, worker: { zuletzt } };
}

export async function entwurfLesen(): Promise<StoerungEntwurf | null> {
  const [e] = await db().select({ w: einstellung.wertJson, g: einstellung.geaendertAm }).from(einstellung).where(eq(einstellung.schluessel, "stoerung_entwurf"));
  const w = e?.w as Partial<StoerungEntwurf> | undefined;
  if (!w || typeof w.text !== "string" || !(w.art && w.art in STOERUNG_ARTEN) || !(w.ziel && w.ziel in STOERUNG_ZIELE)) return null;
  return { art: w.art, ziel: w.ziel, text: w.text, geaendertAm: e!.g.toISOString() };
}

export async function serverDaten(z: Zugriff, erzwingen = false): Promise<ServerDaten> {
  pruefe(z, "server", "lesen");
  const wer: Handelnder = { id: z.konto.id, rolle: z.konto.rolleName };
  const [prepped, hq, entwurf] = await Promise.all([
    mitSpeicher("server", serverSchema, () => serverLesen(wer), { erzwingen, maxAlterMs: 60_000 }),
    hqStatus(),
    entwurfLesen(),
  ]);
  return { darfSchreiben: darf(z, "server", "schreiben"), prepped, hq, entwurf, adminUrl: preppedAdminUrl() };
}
