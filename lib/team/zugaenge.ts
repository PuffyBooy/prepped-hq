import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { konto, zugang } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { datumZuEndeDesTages, ersteFehlermeldung, idEingabe, zugangEingabe } from "@/lib/team-schemas";
import { Eingabefehler } from "./fehler";

/**
 * Zugänge: nur eine LISTE, wer wo Zugang hat (Dienst, Person, Stufe, Besitzer:in, geprüft am).
 * Keine Passwörter fremder Dienste im HQ (CLAUDE.md): Passwörter gehören in den Passwort-Manager.
 */

export async function zugaengeLesen() {
  const besitzer = alias(konto, "besitzer");
  return db()
    .select({
      id: zugang.id, dienst: zugang.dienst, beschreibung: zugang.beschreibung, rolleDort: zugang.rolleDort, seit: zugang.seit,
      bis: zugang.bis, verwaltetIn: zugang.verwaltetIn, geprueftAm: zugang.geprueftAm,
      kontoId: zugang.kontoId, kontoName: konto.name, besitzerName: besitzer.name,
    })
    .from(zugang)
    .innerJoin(konto, eq(zugang.kontoId, konto.id))
    .leftJoin(besitzer, eq(zugang.besitzerId, besitzer.id))
    .orderBy(asc(zugang.dienst), asc(konto.name));
}

export async function zugangGeben(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "team", "schreiben");
  const p = zugangEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const e = p.data;
  const [person] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, e.kontoId));
  if (!person) throw new Eingabefehler("Diese Person gibt es nicht.");
  await db().insert(zugang).values({
    dienst: e.dienst, beschreibung: e.beschreibung, kontoId: e.kontoId, besitzerId: e.besitzerId, rolleDort: e.rolleDort,
    verwaltetIn: e.verwaltetIn, bis: e.bis ? datumZuEndeDesTages(e.bis) : null, geprueftAm: new Date(),
  });
  await protokolliere(z.akteur, `Zugang gegeben (${e.rolleDort})`, `${e.dienst}: ${person.name}`, "zugang");
  // Nur Konten mit Recht „Team“ sehen die Zugänge-Seite: Wer keinen Link bekommt, bekommt nur den Hinweis
  await benachrichtige(e.kontoId, { art: "zugang", text: `Du hast Zugang zu ${e.dienst} (${e.rolleDort}).` });
}

/** „Stufe anklicken = entziehen“ (docs/SEITEN.md). Entzogen wird in der Liste; im Dienst selbst muss man es ebenfalls tun. */
export async function zugangEntziehen(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "team", "schreiben");
  const p = idEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const [weg] = await db().delete(zugang).where(eq(zugang.id, p.data.id)).returning({ dienst: zugang.dienst, kontoId: zugang.kontoId });
  if (!weg) throw new Eingabefehler("Diesen Zugang gibt es nicht mehr.");
  const [person] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, weg.kontoId));
  await protokolliere(z.akteur, "Zugang entzogen", `${weg.dienst}: ${person?.name ?? "?"}`, "zugang");
}

export async function zugangGeprueft(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "team", "schreiben");
  const p = idEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const [z1] = await db().update(zugang).set({ geprueftAm: new Date() }).where(eq(zugang.id, p.data.id)).returning({ dienst: zugang.dienst });
  if (!z1) throw new Eingabefehler("Diesen Zugang gibt es nicht mehr.");
  await protokolliere(z.akteur, "Zugang geprüft", z1.dienst, "zugang");
}
