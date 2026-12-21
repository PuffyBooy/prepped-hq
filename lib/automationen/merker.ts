import "server-only";
import { eq, like, lt, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { MERKER_TAGE } from "./regeln";

/**
 * Merkzettel der Automationen in `einstellung` (Schlüssel `auto_lauf:…` je Tag oder Woche, `auto_sentry:<id>` je Sentry-Problem).
 * `merkeEinmal` legt den Schlüssel atomar an (eindeutiger Index): Nur wer ihn zuerst anlegt, darf handeln, auch bei zwei Workern.
 */

export async function merkeEinmal(schluessel: string): Promise<boolean> {
  const neu = await db().insert(einstellung).values({ schluessel, wertJson: true }).onConflictDoNothing().returning({ id: einstellung.id });
  return neu.length > 0;
}

/** Wenn die Aktion danach scheitert: Merker wieder weg, der nächste Lauf versucht es erneut */
export async function merkerLoeschen(schluessel: string): Promise<void> {
  await db().delete(einstellung).where(eq(einstellung.schluessel, schluessel));
}

/** Tages- und Wochen-Merker nach 40 Tagen wegräumen (die Sentry-Merker bleiben, sonst käme ein altes Problem wieder) */
export async function alteMerkerRaeumen(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - MERKER_TAGE * 86_400_000);
  const weg = await db().delete(einstellung).where(and(like(einstellung.schluessel, "auto_lauf:%"), lt(einstellung.erstelltAm, grenze))).returning({ id: einstellung.id });
  return weg.length;
}
