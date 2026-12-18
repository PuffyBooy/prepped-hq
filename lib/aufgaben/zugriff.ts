import "server-only";
import { asc, eq, type SQL, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { aufgabe, konto, rolle } from "@/lib/db/schema";
import { melden } from "@/lib/echtzeit";
import { istExtern } from "@/lib/chat/zugriff";
import type { PersonAuswahl } from "@/lib/aufgaben-typen";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";

/**
 * Wer darf welche Aufgabe sehen und ändern? Zentrale Stelle für Aufgaben (wie lib/chat/zugriff.ts für den Chat).
 * - Lesen setzt das Recht „Aufgaben“ (lesen) voraus, Ändern „voll“. Externe: nur Aufgaben, die ihnen zugewiesen sind;
 *   sie dürfen Status ändern und kommentieren, sonst nichts.
 * - Aufgaben aus einem privaten Kanal oder einer Direktnachricht sehen nur dessen Mitglieder, die zuständige Person und
 *   wer sie angelegt hat (sonst würde der Titel einer privaten Nachricht an alle im Team durchsickern).
 * - Wer keinen Zugriff hat, bekommt dieselbe Antwort wie bei einer Aufgabe, die es nicht gibt.
 */

export const KEIN_AUFGABE = "Diese Aufgabe gibt es nicht, oder du hast keinen Zugriff darauf.";

export type AufgabeZeile = typeof aufgabe.$inferSelect;

/**
 * SQL-Bedingung „diese Person darf die Aufgabe sehen“, für `where`. Die Tabellennamen stehen im SQL-Text, weil Drizzle
 * in Abfragen mit nur einer Tabelle Spalten ohne Tabellennamen schreibt und die Unterabfragen sonst falsch zuordnen.
 */
export function sichtbar(z: Zugriff): SQL {
  const ich = z.konto.id;
  if (istExtern(z)) return sql`aufgabe.zustaendig_id = ${ich}`;
  return sql`(
    aufgabe.kanal_id is null
    or exists (select 1 from kanal k where k.id = aufgabe.kanal_id and k.privat = false and k.art = 'kanal')
    or exists (select 1 from kanal_mitglied m where m.kanal_id = aufgabe.kanal_id and m.konto_id = ${ich})
    or aufgabe.zustaendig_id = ${ich}
    or aufgabe.erstellt_von = ${ich}
  )`;
}

export type Zugang = { zeile: AufgabeZeile; darfAendern: boolean; darfSchreiben: boolean };

/** Die Aufgabe, wenn die Person sie sehen darf; sonst derselbe Fehler wie bei einer Aufgabe, die es nicht gibt */
export async function aufgabeZugang(z: Zugriff, id: string): Promise<Zugang> {
  pruefe(z, "aufgaben", "lesen");
  const [zeile] = await db().select().from(aufgabe).where(sql`aufgabe.id = ${id} and ${sichtbar(z)}`);
  if (!zeile) throw new KeinZugriffFehler(KEIN_AUFGABE);
  const schreiben = darf(z, "aufgaben", "schreiben");
  return { zeile, darfAendern: schreiben && !istExtern(z), darfSchreiben: schreiben };
}

/** Aktive Konten mit Recht „Aufgaben“ (lesen), für die Auswahl „Zuständig“. Externe sind markiert. */
export async function personenMitAufgaben(jetzt: Date = new Date()): Promise<PersonAuswahl[]> {
  const zeilen = await db()
    .select({ id: konto.id, name: konto.name, farbe: konto.farbe, schluessel: rolle.schluessel, bis: konto.bis })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.status, "aktiv"))
    .orderBy(asc(konto.name));
  const ergebnis: PersonAuswahl[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (zg && darf(zg, "aufgaben", "lesen")) ergebnis.push({ id: k.id, name: k.name, farbe: k.farbe, extern: k.schluessel === "extern" });
  }
  return ergebnis;
}

/**
 * Meldet per Echtzeit „an dieser Aufgabe hat sich etwas geändert“ (nur die ID). Empfänger: alle internen Personen mit
 * Recht „Aufgaben“ und die genannten Zuständigen (auch Externe). Aufgaben aus privaten Kanälen werden trotzdem an alle
 * gemeldet: Die Meldung trägt keinen Inhalt, und jeder holt sich danach nur, was er sehen darf.
 */
export async function aufgabeMelden(id: string, auch: (string | null)[] = []): Promise<void> {
  const intern = (await personenMitAufgaben()).filter((p) => !p.extern).map((p) => p.id);
  const ids = new Set([...intern, ...auch.filter((x): x is string => Boolean(x))]);
  if (ids.size > 0) await melden({ bereich: "aufgabe", id, empfaenger: [...ids] });
}
