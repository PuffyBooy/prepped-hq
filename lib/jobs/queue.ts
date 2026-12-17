import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/**
 * Job-Steuerung wie in Prepped: Tabelle `job` in der HQ-Datenbank, Abholen mit `FOR UPDATE SKIP LOCKED`.
 * Kein Redis, keine Queue-Software. Hier nur das Grundgerüst; die eigentlichen Jobs kommen mit ihren Etappen
 * (Kalender-Sync, Fristen, Mail-Abholung, Wochenbericht …).
 */

export type Job = { id: string; art: string; daten: unknown; versuche: number };

/** Sperre in Sekunden: läuft ein Job länger, darf ihn ein anderer Worker erneut holen. */
const SPERRE_SEKUNDEN = 180;

export async function jobAnlegen(art: string, daten: unknown = {}): Promise<void> {
  await db().execute(sql`insert into job (art, daten_json) values (${art}, ${JSON.stringify(daten)}::jsonb)`);
}

/** Legt einen Job dieser Art nur an, wenn noch keiner wartet oder läuft (für den Zeitplan im Worker) */
export async function jobEinplanen(art: string, daten: unknown = {}): Promise<void> {
  await db().execute(sql`
    insert into job (art, daten_json)
    select ${art}, ${JSON.stringify(daten)}::jsonb
    where not exists (select 1 from job where art = ${art} and status in ('wartet', 'laeuft'))
  `);
}

/** Holt den nächsten Job (oder null) und sperrt ihn für diesen Worker. */
export async function jobHolen(): Promise<Job | null> {
  const zeilen = await db().execute<{ id: string; art: string; daten_json: unknown; versuche: number }>(sql`
    update job set status = 'laeuft', versuche = versuche + 1,
      laeuft_ab = now() + make_interval(secs => ${SPERRE_SEKUNDEN}), geaendert_am = now()
    where id = (
      select id from job
      where status = 'wartet' or (status = 'laeuft' and laeuft_ab < now())
      order by erstellt_am
      for update skip locked
      limit 1
    )
    returning id, art, daten_json, versuche
  `);
  const z = zeilen[0];
  return z ? { id: z.id, art: z.art, daten: z.daten_json, versuche: z.versuche } : null;
}

export async function jobFertig(id: string): Promise<void> {
  await db().execute(sql`update job set status = 'fertig', laeuft_ab = null, geaendert_am = now() where id = ${id}`);
}

/** Nach `maxVersuche` Fehlversuchen bleibt der Job auf „fehler“ (taucht später in Heute als Alarm auf). */
export async function jobFehler(id: string, versuche: number, maxVersuche = 3): Promise<void> {
  const status = versuche >= maxVersuche ? "fehler" : "wartet";
  await db().execute(sql`update job set status = ${status}, laeuft_ab = null, geaendert_am = now() where id = ${id}`);
}
