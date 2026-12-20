import "server-only";
import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, postfachAdresse, postfachGespraech, postfachZugriff } from "@/lib/db/schema";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { adresseSichtbar, darfAdressenVerwalten } from "@/lib/postfach-regeln";
import type { PersonAuswahl } from "@/lib/postfach-typen";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Wer darf im Postfach was? Zentrale Stelle (wie lib/fristen/zugriff.ts).
 * - Lesen setzt das Recht „Postfach“ (lesen) voraus, Ändern und Antworten „voll“. Standard: Owner, Admin, Support voll;
 *   Entwicklung und Social Media nur lesen; Extern nichts (Matrix in lib/rechte-regeln.ts).
 * - Gespräche einer Adresse sieht nur, wer in `postfach_zugriff` steht (alex@ nur Alex). Gespräche aus Prepped (ohne Adresse)
 *   sieht jede Person mit Recht „Postfach“.
 * - Adressen anlegen, ändern und Zugriff vergeben dürfen nur Owner und Admin (und nur mit Recht „Postfach“ voll).
 */

export const KEIN_GESPRAECH = "Dieses Gespräch gibt es nicht, oder du hast keinen Zugriff darauf.";

export const schreibenPruefen = (z: Zugriff): void => pruefe(z, "postfach", "schreiben");

export function verwaltenPruefen(z: Zugriff): void {
  pruefe(z, "postfach", "schreiben");
  if (!darfAdressenVerwalten(z.konto.rolleSchluessel)) throw new KeinZugriffFehler("Adressen verwalten dürfen nur Owner und Admin.");
}

export const darfVerwalten = (z: Zugriff): boolean => darf(z, "postfach", "schreiben") && darfAdressenVerwalten(z.konto.rolleSchluessel);

/** Ids der Adressen, deren Gespräche diese Person sehen darf */
export async function sichtbareAdressIds(z: Zugriff): Promise<string[]> {
  pruefe(z, "postfach", "lesen");
  const zeilen = await db()
    .select({ id: postfachAdresse.id, adresse: postfachAdresse.adresse })
    .from(postfachZugriff)
    .innerJoin(postfachAdresse, eq(postfachAdresse.id, postfachZugriff.adresseId))
    .where(eq(postfachZugriff.kontoId, z.konto.id));
  return zeilen.filter((a) => adresseSichtbar(a.adresse, true, z.istOwner)).map((a) => a.id);
}

/** SQL-Bedingung „diese Person darf das Gespräch sehen“ */
export function sichtbarBedingung(adressIds: string[]): SQL {
  const ohneAdresse = isNull(postfachGespraech.adresseId);
  return adressIds.length ? (or(ohneAdresse, inArray(postfachGespraech.adresseId, adressIds)) as SQL) : ohneAdresse;
}

export type GespraechZeileDb = typeof postfachGespraech.$inferSelect;

/** Holt ein Gespräch, wenn die Person es sehen darf (sonst derselbe Fehler wie bei „gibt es nicht“) */
export async function gespraechZugang(z: Zugriff, id: string): Promise<GespraechZeileDb> {
  const ids = await sichtbareAdressIds(z);
  const [g] = await db().select().from(postfachGespraech).where(and(eq(postfachGespraech.id, id), sichtbarBedingung(ids)));
  if (!g) throw new Eingabefehler(KEIN_GESPRAECH);
  return g;
}

/** Aktive Konten mit Recht „Postfach“ (lesen), für „Zuständig“ */
export async function personenFuerPostfach(jetzt: Date = new Date()): Promise<PersonAuswahl[]> {
  const zeilen = await db().select({ id: konto.id, name: konto.name, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv")).orderBy(konto.name);
  const ergebnis: PersonAuswahl[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (zg && darf(zg, "postfach", "lesen")) ergebnis.push({ id: k.id, name: k.name });
  }
  return ergebnis;
}

/** Darf diese Person Gespräche bearbeiten UND ist sie für dieses Gespräch zuständig sein dürfend? (Recht + Sichtbarkeit) */
export async function zustaendigPruefen(kontoId: string | null | undefined, gespraech: GespraechZeileDb): Promise<PersonAuswahl | null> {
  if (!kontoId) return null;
  const p = (await personenFuerPostfach()).find((x) => x.id === kontoId);
  if (!p) throw new Eingabefehler("Diese Person gibt es nicht oder sie hat keinen Zugang zum Postfach.");
  if (gespraech.adresseId) {
    const [adr] = await db().select({ adresse: postfachAdresse.adresse }).from(postfachAdresse).where(eq(postfachAdresse.id, gespraech.adresseId));
    const [eintrag] = await db().select({ id: postfachZugriff.id }).from(postfachZugriff).where(and(eq(postfachZugriff.adresseId, gespraech.adresseId), eq(postfachZugriff.kontoId, kontoId)));
    const zg = await zugriffFuerKonto(kontoId);
    if (!adr || !zg || !adresseSichtbar(adr.adresse, Boolean(eintrag), zg.istOwner)) throw new Eingabefehler("Diese Person hat keinen Zugriff auf die Adresse dieses Gesprächs.");
  }
  return p;
}
