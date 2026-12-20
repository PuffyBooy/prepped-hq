import "server-only";
import { and, asc, eq, lte } from "drizzle-orm";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { foerderung, frist } from "@/lib/db/schema";
import { NAHE_TAGE } from "@/lib/fristen-regeln";
import { darf, type Zugriff } from "@/lib/rechte";

export type HeuteFrist = { id: string; titel: string; datum: string; antragId: string | null; antragName: string | null; ueberfaellig: boolean };

/**
 * Karte „Fristen“ auf der Seite Heute: MEINE offenen Fristen, die in den nächsten 7 Tagen fällig oder schon überfällig sind
 * (überfällige zuerst). Es zählt nur die Zuständigkeit (`zust_id`): Wem eine Frist zugewiesen ist, sieht sie hier, auch ohne
 * Recht auf die Seite (der Link erscheint nur mit Recht). Fremde Fristen kommen nie in diese Liste.
 */
export async function meineFristenHeute(z: Zugriff, jetzt: Date = new Date(), grenze = 8): Promise<{ fristen: HeuteFrist[]; gesamt: number; ueberfaellig: number; darfSeite: boolean }> {
  const heute = wienerTag(jetzt);
  const zeilen = await db()
    .select({ id: frist.id, titel: frist.titel, datum: frist.datum, antragId: foerderung.id, antragName: foerderung.programm })
    .from(frist)
    .leftJoin(foerderung, eq(foerderung.fristId, frist.id))
    .where(and(eq(frist.zustId, z.konto.id), eq(frist.erledigt, false), lte(frist.datum, tageDazu(heute, NAHE_TAGE))))
    .orderBy(asc(frist.datum), asc(frist.titel));
  const alle = zeilen.map((f) => ({ ...f, antragId: f.antragId ?? null, antragName: f.antragName ?? null, ueberfaellig: f.datum < heute }));
  return { fristen: alle.slice(0, grenze), gesamt: alle.length, ueberfaellig: alle.filter((f) => f.ueberfaellig).length, darfSeite: darf(z, "foerderungen", "lesen") };
}
