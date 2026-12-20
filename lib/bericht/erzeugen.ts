import { and, eq, sql } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { berichtFenster, berichtMarkdown, berichtTitel, letzterTermin, type BerichtFenster } from "@/lib/bericht-regeln";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { wochenbericht } from "@/lib/db/schema";
import { protokolliere, SYSTEM, type Akteur } from "@/lib/protokoll";
import { ABSCHNITTE } from "@/lib/bericht-regeln";
import { berichtDatenSammeln } from "./daten";
import { berichtEinstellungen } from "./einstellungen";

/**
 * Wochenbericht erzeugen: ein ENTWURF aus einer festen Vorlage (keine KI). Der Worker prüft alle 10 Minuten, ob zur eingestellten
 * Zeit (Standard Montag 7:30, Wien) schon der Bericht der Woche da ist, und legt ihn sonst an. Es gibt nie zwei Berichte für dieselbe
 * KW (eindeutig über Jahr und KW). Der Entwurf geht NIE nach außen: Mail und #general nur durch Alex mit Bestätigung (lib/bericht/schreiben.ts).
 */

async function ownerIds(): Promise<string[]> {
  const z = await db().execute<{ id: string }>(sql`select k.id from konto k join rolle r on r.id = k.rolle_id where r.schluessel = 'owner' and k.status = 'aktiv'`);
  return [...z].map((r) => r.id);
}

export async function berichtFuerWoche(jahr: number, kw: number) {
  const [r] = await db().select().from(wochenbericht).where(and(eq(wochenbericht.jahr, jahr), eq(wochenbericht.kw, kw)));
  return r ?? null;
}

/** Legt den Entwurf für ein Fenster an, wenn es für diese KW noch keinen gibt. Gibt die ID und `neu` zurück. */
export async function berichtAnlegen(fenster: BerichtFenster, akteur: Akteur, jetzt: Date = new Date(), beispiel = false): Promise<{ id: string; neu: boolean }> {
  const da = await berichtFuerWoche(fenster.jahr, fenster.kw);
  if (da) return { id: da.id, neu: false };
  const einst = await berichtEinstellungen();
  const daten = await berichtDatenSammeln(fenster, jetzt);
  const ausgeblendet = ABSCHNITTE.filter((a) => !einst.abschnitte.includes(a));
  const titel = berichtTitel(fenster);
  const [neu] = await db().insert(wochenbericht).values({
    kw: fenster.kw, jahr: fenster.jahr, von: fenster.von, bis: fenster.bis, titel, zahlenJson: JSON.stringify(daten),
    inhaltMd: berichtMarkdown(titel, daten, ausgeblendet, ""), ausgeblendetJson: JSON.stringify(ausgeblendet), beispiel,
  }).onConflictDoNothing({ target: [wochenbericht.jahr, wochenbericht.kw] }).returning({ id: wochenbericht.id });
  if (!neu) {
    // Zwischen Prüfung und Einfügen war ein anderer Lauf schneller: dessen Bericht gilt
    const sieger = await berichtFuerWoche(fenster.jahr, fenster.kw);
    return { id: sieger?.id ?? "", neu: false };
  }
  await protokolliere(akteur, "Wochenbericht als Entwurf erstellt", titel, "bericht");
  for (const id of await ownerIds()) await benachrichtige(id, { art: "bericht", text: `Der Wochenbericht ${titel.split(" · ")[0]} liegt als Entwurf bereit.`, link: `/bericht?id=${neu.id}` });
  return { id: neu.id, neu: true };
}

/** Worker: ist der Bericht der Woche fällig und noch nicht da? Dann anlegen. */
export async function wochenberichtErzeugen(jetzt: Date = new Date()): Promise<{ erzeugt: boolean; id: string | null }> {
  const einst = await berichtEinstellungen();
  const termin = letzterTermin(jetzt, wienerTag(jetzt), einst.versand);
  const r = await berichtAnlegen(berichtFenster(termin.tag, einst.versand), SYSTEM, jetzt);
  return { erzeugt: r.neu, id: r.id || null };
}
