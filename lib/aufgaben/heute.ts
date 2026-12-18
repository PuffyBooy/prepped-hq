import "server-only";
import { and, asc, eq, lt, ne, or, isNotNull, sql } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe } from "@/lib/db/schema";
import { darf, type Zugriff } from "@/lib/rechte";
import { sichtbar } from "./zugriff";

export type HeuteAufgabe = { id: string; nummer: number; titel: string; status: string; prio: string; frist: string | null; ueberfaellig: boolean };

/**
 * „Meine Aufgaben heute“ auf der Seite Heute: mir zugewiesene, offene Aufgaben, die heute fällig oder überfällig sind
 * (überfällige zuerst, dann nach Priorität). Ohne Recht „Aufgaben“ gibt es nichts. Unteraufgaben zählen mit.
 */
export async function meineAufgabenHeute(z: Zugriff, jetzt: Date = new Date(), grenze = 8): Promise<{ aufgaben: HeuteAufgabe[]; gesamt: number; ueberfaellig: number }> {
  if (!darf(z, "aufgaben", "lesen")) return { aufgaben: [], gesamt: 0, ueberfaellig: 0 };
  const heute = wienerTag(jetzt);
  const zeilen = await db()
    .select({ id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, status: aufgabe.status, prio: aufgabe.prio, frist: aufgabe.frist })
    .from(aufgabe)
    .where(and(eq(aufgabe.zustaendigId, z.konto.id), ne(aufgabe.status, "erledigt"), isNotNull(aufgabe.frist), or(eq(aufgabe.frist, heute), lt(aufgabe.frist, heute)), sichtbar(z)))
    .orderBy(asc(aufgabe.frist), sql`case ${aufgabe.prio} when 'hoch' then 0 when 'mittel' then 1 else 2 end`, asc(aufgabe.nummer));
  const alle = zeilen.map((r) => ({ ...r, ueberfaellig: r.frist !== null && r.frist < heute }));
  return { aufgaben: alle.slice(0, grenze), gesamt: alle.length, ueberfaellig: alle.filter((a) => a.ueberfaellig).length };
}
