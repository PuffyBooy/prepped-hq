import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { benachrichtigung } from "@/lib/db/schema";
import { melden } from "@/lib/echtzeit";

/**
 * Benachrichtigungen (Glocke). Gelesen wird immer nur für die EIGENE Person: Jede Abfrage und jede Änderung hat
 * `konto_id` in der Bedingung, nie nur die ID der Benachrichtigung (sonst könnte man fremde als gelesen markieren).
 */

export type BenachrichtigungZeile = { id: string; art: string; text: string; link: string | null; gelesen: boolean; erstelltAm: Date };

/** Nur Pfade im HQ sind als Link erlaubt (kein „https://fremde-seite“, kein „javascript:“) */
export function sicherLink(link: string | null | undefined): string | null {
  if (!link) return null;
  return /^\/(?!\/)[^\s]*$/.test(link) ? link : null;
}

/** Neue Benachrichtigung anlegen und der Person sofort melden (Echtzeit) */
export async function benachrichtige(kontoId: string, eingabe: { art: string; text: string; link?: string | null }): Promise<string> {
  const [neu] = await db()
    .insert(benachrichtigung)
    .values({ kontoId, art: eingabe.art, text: eingabe.text.slice(0, 300), link: sicherLink(eingabe.link) })
    .returning({ id: benachrichtigung.id });
  if (!neu) throw new Error("Benachrichtigung wurde nicht gespeichert.");
  await melden({ bereich: "benachrichtigung", id: neu.id, empfaenger: [kontoId] });
  return neu.id;
}

export async function benachrichtigungenLesen(kontoId: string, grenze = 30): Promise<BenachrichtigungZeile[]> {
  return db()
    .select({ id: benachrichtigung.id, art: benachrichtigung.art, text: benachrichtigung.text, link: benachrichtigung.link, gelesen: benachrichtigung.gelesen, erstelltAm: benachrichtigung.erstelltAm })
    .from(benachrichtigung)
    .where(eq(benachrichtigung.kontoId, kontoId))
    .orderBy(desc(benachrichtigung.erstelltAm))
    .limit(grenze);
}

export async function ungelesenZahl(kontoId: string): Promise<number> {
  const [z] = await db().select({ n: count() }).from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, kontoId), eq(benachrichtigung.gelesen, false)));
  return z?.n ?? 0;
}

/** Einzelne als gelesen markieren (nur eigene) */
export async function alsGelesen(kontoId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db().update(benachrichtigung).set({ gelesen: true }).where(and(eq(benachrichtigung.kontoId, kontoId), inArray(benachrichtigung.id, ids)));
  await melden({ bereich: "benachrichtigung", empfaenger: [kontoId] });
}

/** „Alle als gelesen“ */
export async function alleAlsGelesen(kontoId: string): Promise<void> {
  await db().update(benachrichtigung).set({ gelesen: true }).where(and(eq(benachrichtigung.kontoId, kontoId), eq(benachrichtigung.gelesen, false)));
  await melden({ bereich: "benachrichtigung", empfaenger: [kontoId] });
}
