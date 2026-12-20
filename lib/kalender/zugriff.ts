import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { konto, termin, terminTeilnehmer } from "@/lib/db/schema";
import type { KalenderPerson } from "@/lib/kalender-typen";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Wer darf welchen Termin sehen und ändern? Zentrale Stelle für den Kalender (wie lib/aufgaben/zugriff.ts).
 * - Lesen setzt das Recht „Kalender“ (lesen) voraus, Ändern „voll“. Extern sieht nur Termine, bei denen die Person selbst
 *   Teilnehmer:in oder Ersteller:in ist, und ändert nichts.
 * - Ebene „Meine“: nur Ersteller:in und Eingeladene (auch der Owner sieht fremde „Meine“-Termine nicht).
 * - Google-Termine sehen andere nur als „Beschäftigt“ (kein Titel, keine Notiz); geändert werden sie nur in Google.
 * - Wer keinen Zugriff hat, bekommt dieselbe Antwort wie bei einem Termin, den es nicht gibt.
 */

export const KEIN_TERMIN = "Diesen Termin gibt es nicht, oder du hast keinen Zugriff darauf.";
export const NUR_INTERN = "Das darf nur, wer den Kalender bearbeiten darf.";
export const NUR_IN_GOOGLE = "Dieser Termin kommt aus Google Kalender und ist nur dort änderbar.";

export type TerminZeile = typeof termin.$inferSelect;
export type Beteiligt = { erstellerId: string | null; teilnehmerIds: readonly string[] };

export const bin = (z: Zugriff, t: Beteiligt): boolean => t.erstellerId === z.konto.id || t.teilnehmerIds.includes(z.konto.id);

/** Darf die Person diesen (eigenen oder Team-)Termin sehen? Google-Termine: siehe `googleSicht` */
export function terminSichtbar(z: Zugriff, t: Beteiligt & { ebene: string }): boolean {
  if (!darf(z, "kalender", "lesen")) return false;
  if (istExtern(z) || t.ebene === "meine") return bin(z, t);
  return true;
}

/** Wie sieht die Person einen Google-Termin? `voll` nur die Besitzer:in, alle anderen „beschaeftigt“; Extern gar nicht */
export function googleSicht(z: Zugriff, t: { erstellerId: string | null }): "voll" | "beschaeftigt" | "keine" {
  if (!darf(z, "kalender", "lesen")) return "keine";
  if (t.erstellerId === z.konto.id) return "voll";
  return istExtern(z) ? "keine" : "beschaeftigt";
}

/** Darf die Person diesen HQ-Termin ändern oder löschen? */
export function terminAenderbar(z: Zugriff, t: Beteiligt & { quelle: string; ebene: string }): boolean {
  if (t.quelle !== "hq") return false;
  if (!darf(z, "kalender", "schreiben") || istExtern(z)) return false;
  // „Meine“-Termine gehören den Beteiligten; alles andere ist ein gemeinsamer Teamkalender
  return t.ebene === "meine" ? bin(z, t) : true;
}

export function schreibenPruefen(z: Zugriff): void {
  pruefe(z, "kalender", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

/** Aktive Konten mit Recht „Kalender“ (lesen), für die Auswahl „Teilnehmer“. Externe sind enthalten, wenn die Rolle das Recht hat. */
export async function personenFuerKalender(jetzt: Date = new Date()): Promise<KalenderPerson[]> {
  const zeilen = await db().select({ id: konto.id, name: konto.name, farbe: konto.farbe, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv")).orderBy(asc(konto.name));
  const ergebnis: KalenderPerson[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (zg && darf(zg, "kalender", "lesen")) ergebnis.push({ id: k.id, name: k.name, farbe: k.farbe });
  }
  return ergebnis;
}

export async function teilnehmerPruefen(ids: readonly string[]): Promise<string[]> {
  const einmalig = [...new Set(ids)];
  if (einmalig.length === 0) return [];
  const erlaubt = new Set((await personenFuerKalender()).map((p) => p.id));
  if (einmalig.some((i) => !erlaubt.has(i))) throw new Eingabefehler("Eine eingeladene Person gibt es nicht oder sie hat keinen Zugang zum Kalender.");
  return einmalig;
}

export async function teilnehmerIds(terminIds: string[]): Promise<Map<string, string[]>> {
  const karte = new Map<string, string[]>();
  if (terminIds.length === 0) return karte;
  const zeilen = await db().select().from(terminTeilnehmer).where(inArray(terminTeilnehmer.terminId, terminIds));
  for (const z of zeilen) karte.set(z.terminId, [...(karte.get(z.terminId) ?? []), z.kontoId]);
  return karte;
}

/** Der Termin, wenn die Person ihn sehen darf; sonst derselbe Fehler wie bei einem Termin, den es nicht gibt */
export async function terminZugang(z: Zugriff, id: string): Promise<{ zeile: TerminZeile; teilnehmer: string[]; darfAendern: boolean }> {
  pruefe(z, "kalender", "lesen");
  const [zeile] = await db().select().from(termin).where(and(eq(termin.id, id)));
  if (!zeile) throw new KeinZugriffFehler(KEIN_TERMIN);
  const teilnehmer = (await teilnehmerIds([id])).get(id) ?? [];
  const b = { erstellerId: zeile.erstellerId, teilnehmerIds: teilnehmer, ebene: zeile.ebene };
  const sichtbar = zeile.quelle === "google" ? googleSicht(z, zeile) === "voll" : terminSichtbar(z, b);
  if (!sichtbar) throw new KeinZugriffFehler(KEIN_TERMIN);
  return { zeile, teilnehmer, darfAendern: terminAenderbar(z, { ...b, quelle: zeile.quelle }) };
}
