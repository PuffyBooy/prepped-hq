import "server-only";
import { asc, eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import type { PersonFrist } from "@/lib/fristen-typen";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Wer darf Fristen und Anträge sehen und ändern? Zentrale Stelle für Förderungen & Fristen (wie lib/aufgaben/zugriff.ts).
 * - Lesen setzt das Recht „Förderungen“ (lesen) voraus, Ändern „voll“. Standard: nur Owner und Admin (Matrix in lib/rechte-regeln.ts).
 * - Externe sehen (falls Alex ihrer Rolle das Recht gibt) nur, was ihnen zugewiesen ist, und ändern nichts.
 * - Verantwortlich kann nur sein, wer den Bereich sehen darf (sonst bekäme die Person Erinnerungen, die sie nicht öffnen kann).
 */

export const NUR_INTERN = "Das darf nur, wer Förderungen bearbeiten darf.";

export function schreibenPruefen(z: Zugriff): void {
  pruefe(z, "foerderungen", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

/** SQL-Bedingung „diese Person darf den Eintrag sehen“ für Fristen (`spalte` = Spalte der Zuständigkeit, mit Tabellennamen) */
export function sichtbarFuer(z: Zugriff, spalte: SQLWrapper): SQL {
  return istExtern(z) ? sql`${spalte} = ${z.konto.id}` : sql`true`;
}

/** Aktive Konten mit Recht „Förderungen“ (lesen), für die Auswahl „Verantwortlich“ */
export async function personenFuerFristen(jetzt: Date = new Date()): Promise<PersonFrist[]> {
  const zeilen = await db().select({ id: konto.id, name: konto.name, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv")).orderBy(asc(konto.name));
  const ergebnis: PersonFrist[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (zg && darf(zg, "foerderungen", "lesen")) ergebnis.push({ id: k.id, name: k.name });
  }
  return ergebnis;
}

export async function verantwortlichPruefen(kontoId: string | null | undefined): Promise<PersonFrist | null> {
  if (!kontoId) return null;
  const p = (await personenFuerFristen()).find((x) => x.id === kontoId);
  if (!p) throw new Eingabefehler("Diese Person gibt es nicht oder sie hat keinen Zugang zu Förderungen & Fristen.");
  return p;
}
