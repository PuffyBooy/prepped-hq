import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { kiCode, kiToken } from "@/lib/db/schema";
import { ENTWURF_TAGE, KI_PROTOKOLL_TAGE } from "./regeln";

/**
 * Aufräumen für „KI verbinden“ (läuft täglich im hq-worker mit den anderen Aufräum-Jobs):
 * - abgelaufene Autorisierungscodes und Tokens weg,
 * - Clients ohne bestehende Verbindung nach 7 Tagen weg (die Registrierung ist offen),
 * - Entwürfe, die 14 Tage niemand entschieden hat, verfallen (wie abgelehnt, ohne Inhalt),
 * - Protokoll-Zeilen der KI nach 12 Monaten weg.
 */
export async function kiAufraeumen(jetzt: Date = new Date()): Promise<void> {
  const tage = (n: number) => new Date(jetzt.getTime() - n * 86_400_000).toISOString();
  await db().delete(kiCode).where(lt(kiCode.bis, jetzt));
  await db().delete(kiToken).where(lt(kiToken.bis, jetzt));
  // Hochlade-Links der Videodatenbank: einen Tag nach Ablauf weg
  await db().execute(sql`delete from ki_upload where bis < ${new Date(jetzt.getTime() - 86_400_000).toISOString()}::timestamptz`);
  await db().execute(sql`delete from ki_client c where c.erstellt_am < ${tage(7)}::timestamptz and not exists (select 1 from ki_verbindung v where v.client_id = c.client_id and v.getrennt_am is null)`);
  await db().execute(sql`update ki_aktion set status = 'abgelehnt', payload_json = null, entschieden_am = ${jetzt.toISOString()}::timestamptz where status = 'offen' and erstellt_am < ${tage(ENTWURF_TAGE)}::timestamptz`);
  await db().execute(sql`delete from ki_aktion where erstellt_am < ${tage(KI_PROTOKOLL_TAGE)}::timestamptz`);
}
