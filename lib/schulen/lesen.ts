import "server-only";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe, frist, konto, schuleAnfrageEntscheidung, schuleKontakt, schuleVerlauf } from "@/lib/db/schema";
import { schulAnfragenLesen, schulZugaengeLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { personenMitRecht } from "@/lib/personen";
import type { PersonAuswahl } from "@/lib/postfach-typen";
import { schulAnfragenSchema, schulZugaengeSchema, type SchulAnfrage, type SchulZugang } from "@/lib/prepped-vertrag";
import { hinweisVon } from "@/lib/quelle-hinweis";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { lizenzVerlaengern, schulenSatz, type Verlaengerung } from "@/lib/schulen-regeln";
import { mitSpeicher, type Quelle } from "@/lib/zahlen/speicher";

/**
 * Schul-CRM lesen. Recht „Schulen“ (lesen). Anfragen und Zugänge kommen live aus Prepped (nur gelesen, Zwischenspeicher), das CRM
 * selbst ist HQ-Eigentum (Geschäftskontakte der Schulen, keine Schüler:innen). Schul-Zugänge zeigen NUR Summen je Schule.
 */

const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });
export const ANFRAGEN_SCHLUESSEL = "schul-anfragen";
export const ZUGAENGE_SCHLUESSEL = "schul-zugaenge";

export type SchuleZeile = {
  id: string; name: string; ort: string; schulform: string; bundesland: string; ansprechperson: string; funktion: string; kontaktMail: string; quelle: string;
  status: string; zustId: string | null; zustName: string | null; naechsterSchritt: string; faellig: string | null; letzteAktivitaet: string;
  /** aktive Nutzer:innen laut Prepped (nur die Summe), `null` ohne Verbindung oder ohne Verweis */
  schueler: number | null; preppedSchuleId: string | null; postfachGespraechId: string | null;
};
export type AnfrageZeile = SchulAnfrage & { zustId: string | null; zustName: string | null };
export type ZugangZeile = SchulZugang & { verlaengern: Verlaengerung; crmSchuleId: string | null };

export type SchulenSeite = {
  heute: string;
  anfragenQuelle: Quelle<null>;
  anfragen: AnfrageZeile[];
  abgelehnt: { anfrageId: string; schule: string; grund: string }[];
  zugaengeQuelle: Quelle<null>;
  zugaenge: ZugangZeile[];
  schulen: SchuleZeile[];
  personen: PersonAuswahl[];
  darfSchreiben: boolean;
  faellig: number;
  satz: string;
};

export async function schulenSeite(z: Zugriff, jetzt: Date = new Date()): Promise<SchulenSeite> {
  pruefe(z, "schulen", "lesen");
  const heute = wienerTag(jetzt);
  const [aq, zq] = await Promise.all([
    mitSpeicher(ANFRAGEN_SCHLUESSEL, schulAnfragenSchema, () => schulAnfragenLesen(wer(z)), { jetzt }),
    mitSpeicher(ZUGAENGE_SCHLUESSEL, schulZugaengeSchema, () => schulZugaengeLesen(wer(z)), { jetzt }),
  ]);
  const namen = new Map((await db().select({ id: konto.id, name: konto.name }).from(konto)).map((k) => [k.id, k.name]));
  const inst = aktiveInstallation();
  const entsch = await db().select().from(schuleAnfrageEntscheidung).where(eq(schuleAnfrageEntscheidung.installation, inst));
  const nachAnfrage = new Map(entsch.map((e) => [e.anfrageRef, e]));
  const alleAnfragen = aq.zustand === "ok" || aq.zustand === "veraltet" ? aq.daten.anfragen : [];
  const anfragen: AnfrageZeile[] = alleAnfragen
    .filter((a) => {
      const e = nachAnfrage.get(a.id);
      return !e || e.entscheidung === "offen";
    })
    .map((a) => ({ ...a, zustId: nachAnfrage.get(a.id)?.zustId ?? null, zustName: namen.get(nachAnfrage.get(a.id)?.zustId ?? "") ?? null }));
  const abgelehnt = entsch.filter((e) => e.entscheidung === "abgelehnt").map((e) => ({ anfrageId: e.anfrageRef, schule: alleAnfragen.find((a) => a.id === e.anfrageRef)?.schule ?? "Anfrage", grund: e.grund ?? "" }));

  const zugangsListe = zq.zustand === "ok" || zq.zustand === "veraltet" ? zq.daten.schulen : [];
  const nachPrepped = new Map(zugangsListe.map((s) => [s.id, s]));

  const zeilen = await db()
    .select({
      s: schuleKontakt, zustName: konto.name, fristErledigt: frist.erledigt,
      letzte: sql<Date>`coalesce((select max(${schuleVerlauf.zeit}) from ${schuleVerlauf} where ${schuleVerlauf.schuleKontaktId} = ${schuleKontakt.id}), ${schuleKontakt.geaendertAm})`,
    })
    .from(schuleKontakt)
    .leftJoin(konto, eq(konto.id, schuleKontakt.zustId))
    .leftJoin(frist, eq(frist.id, schuleKontakt.fristId))
    .where(eq(schuleKontakt.installation, inst))
    .orderBy(asc(schuleKontakt.name));
  const schulen: SchuleZeile[] = zeilen.map(({ s, zustName, letzte }) => ({
    id: s.id, name: s.name, ort: s.ort, schulform: s.schulform, bundesland: s.bundesland, ansprechperson: s.ansprechperson, funktion: s.funktion, kontaktMail: s.kontaktMail,
    quelle: s.quelle, status: s.status, zustId: s.zustId, zustName: zustName ?? null, naechsterSchritt: s.naechsterSchritt, faellig: s.faellig,
    letzteAktivitaet: new Date(letzte).toISOString(), schueler: s.preppedSchuleId ? (nachPrepped.get(s.preppedSchuleId)?.nutzerAktiv ?? null) : null,
    preppedSchuleId: s.preppedSchuleId, postfachGespraechId: s.postfachGespraechId,
  }));
  const crmNachPrepped = new Map(schulen.filter((s) => s.preppedSchuleId).map((s) => [s.preppedSchuleId as string, s.id]));
  const zugaenge: ZugangZeile[] = zugangsListe.map((s) => ({ ...s, verlaengern: lizenzVerlaengern(s.lizenzBis, heute), crmSchuleId: crmNachPrepped.get(s.id) ?? null }));
  const faellig = schulen.filter((s) => s.naechsterSchritt && s.faellig && s.faellig <= heute).length;
  return {
    heute, anfragenQuelle: hinweisVon(aq), anfragen, abgelehnt, zugaengeQuelle: hinweisVon(zq), zugaenge, schulen,
    personen: await personenMitRecht("schulen", "lesen", jetzt), darfSchreiben: darf(z, "schulen", "schreiben"), faellig,
    satz: schulenSatz(aq.zustand === "ok" || aq.zustand === "veraltet" ? anfragen.length : null, faellig, schulen.length),
  };
}

export type VerlaufZeile = { id: string; art: string; text: string; autor: string | null; zeit: string };
export type SchuleDetail = {
  schule: SchuleZeile;
  verlauf: VerlaufZeile[];
  aufgaben: { id: string; nummer: number; titel: string; status: string }[];
  darfAufgaben: boolean;
  darfPostfach: boolean;
};

export async function schuleDetail(z: Zugriff, schuleId: string, jetzt: Date = new Date()): Promise<SchuleDetail | null> {
  pruefe(z, "schulen", "lesen");
  const seite = await schulenSeite(z, jetzt);
  const s = seite.schulen.find((x) => x.id === schuleId);
  if (!s) return null;
  const verlauf = await db().select({ id: schuleVerlauf.id, art: schuleVerlauf.art, text: schuleVerlauf.text, autor: konto.name, zeit: schuleVerlauf.zeit })
    .from(schuleVerlauf).leftJoin(konto, eq(konto.id, schuleVerlauf.autorId)).where(eq(schuleVerlauf.schuleKontaktId, schuleId)).orderBy(desc(schuleVerlauf.zeit)).limit(100);
  const darfAufgaben = darf(z, "aufgaben", "lesen");
  const aufgaben = darfAufgaben ? await db().select({ id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, status: aufgabe.status }).from(aufgabe).where(and(eq(aufgabe.quelle, "schule"), eq(aufgabe.quelleId, schuleId))).orderBy(desc(aufgabe.nummer)) : [];
  return { schule: s, verlauf: verlauf.map((v) => ({ ...v, zeit: v.zeit.toISOString() })), aufgaben, darfAufgaben, darfPostfach: darf(z, "postfach", "lesen") };
}
