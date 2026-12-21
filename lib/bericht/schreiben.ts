import "server-only";
import { eq } from "drizzle-orm";
import { beitreten } from "@/lib/chat/kanaele";
import { senden } from "@/lib/chat/schreiben";
import { ABSCHNITTE, berichtChatText, berichtFenster, berichtMarkdown, letzterTermin, type AbschnittId } from "@/lib/bericht-regeln";
import {
  berichtAbschnittEingabe, berichtEinstellungenEingabe, berichtIdEingabe, berichtKommentarEingabe, berichtSendenEingabe,
} from "@/lib/bericht-schemas";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { wochenbericht } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { darf, KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { berichtDatenSammeln } from "./daten";
import { berichtEinstellungen, berichtEinstellungenSpeichern } from "./einstellungen";
import { berichtAnlegen } from "./erzeugen";
import { berichtHolen, detailVon, empfaengerListe, generalKanal } from "./lesen";
import { berichtMail } from "./versand";
import { schreibenPruefen, sendenPruefen } from "./zugriff";

/**
 * Wochenbericht schreiben. Jede Funktion prüft zuerst das Recht (Server), danach die Eingabe mit zod, und schreibt ins Protokoll.
 * Nach außen geht nichts ohne Bestätigung: Mail und #general verlangen `bestaetigt: true` und den Owner. Ein gesendeter Bericht
 * bleibt, wie er war. Wird ein geprüfter Bericht danach geändert, ist er wieder ein Entwurf (geprüft gilt nur für genau diese Fassung).
 */

const lesen = <T>(schema: { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};

const GESENDET = "Ein gesendeter Bericht lässt sich nicht mehr ändern.";

/** Speichert Änderungen, rendert den Text neu und nimmt „geprüft“ zurück */
async function aendern(id: string, set: Partial<typeof wochenbericht.$inferInsert>, kommentar: string, ausgeblendet: readonly string[], daten: ReturnType<typeof detailVon>["daten"], titel: string): Promise<void> {
  await db().update(wochenbericht).set({
    ...set, inhaltMd: berichtMarkdown(titel, daten, ausgeblendet, kommentar), status: "entwurf", geprueftVon: null, geprueftAm: null, geaendertAm: new Date(),
  }).where(eq(wochenbericht.id, id));
}

/** Den Entwurf für die aktuell fällige Woche jetzt anlegen (statt auf den Zeitplan zu warten). Gibt es ihn schon, wird er geöffnet. */
export async function entwurfJetzt(z: Zugriff, jetzt: Date = new Date()): Promise<{ id: string; neu: boolean }> {
  schreibenPruefen(z);
  const einst = await berichtEinstellungen();
  const termin = letzterTermin(jetzt, wienerTag(jetzt), einst.versand);
  return berichtAnlegen(berichtFenster(termin.tag, einst.versand), z.akteur, jetzt);
}

export async function kommentarSpeichern(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(berichtKommentarEingabe, roh);
  const r = await berichtHolen(e.id);
  if (r.status === "gesendet") throw new Eingabefehler(GESENDET);
  if (e.kommentar === r.kommentar) return;
  const d = detailVon(r);
  await aendern(r.id, { kommentar: e.kommentar }, e.kommentar, d.ausgeblendet, d.daten, r.titel);
  await protokolliere(z.akteur, "Kommentar im Wochenbericht geändert", r.titel, "bericht");
}

export async function abschnittUmschalten(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(berichtAbschnittEingabe, roh);
  const r = await berichtHolen(e.id);
  if (r.status === "gesendet") throw new Eingabefehler(GESENDET);
  const d = detailVon(r);
  const neu: AbschnittId[] = ABSCHNITTE.filter((a) => (a === e.abschnitt ? !e.sichtbar : d.ausgeblendet.includes(a)));
  if (neu.join() === d.ausgeblendet.join()) return;
  await aendern(r.id, { ausgeblendetJson: JSON.stringify(neu) }, r.kommentar, neu, d.daten, r.titel);
  await protokolliere(z.akteur, `Abschnitt ${e.sichtbar ? "eingeblendet" : "ausgeblendet"} im Wochenbericht`, `${r.titel}: ${e.abschnitt}`, "bericht");
}

/** Zahlen und Listen neu holen (nur Entwurf und geprüfte Berichte); der Kommentar und die Auswahl der Abschnitte bleiben */
export async function zahlenNeuHolen(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<void> {
  schreibenPruefen(z);
  const { id } = lesen(berichtIdEingabe, roh);
  const r = await berichtHolen(id);
  if (r.status === "gesendet") throw new Eingabefehler(GESENDET);
  const d = detailVon(r);
  const neu = await berichtDatenSammeln({ von: r.von, bis: r.bis }, jetzt);
  await aendern(r.id, { zahlenJson: JSON.stringify(neu) }, r.kommentar, d.ausgeblendet, neu, r.titel);
  await protokolliere(z.akteur, "Zahlen im Wochenbericht neu geholt", r.titel, "bericht");
}

/** „Als geprüft markieren“: Alex hat den Bericht gelesen (nur Owner). Jede spätere Änderung nimmt das zurück. */
export async function alsGeprueft(z: Zugriff, roh: unknown): Promise<void> {
  sendenPruefen(z);
  const { id } = lesen(berichtIdEingabe, roh);
  const r = await berichtHolen(id);
  if (r.status === "gesendet") throw new Eingabefehler(GESENDET);
  await db().update(wochenbericht).set({ status: "geprueft", geprueftVon: z.konto.id, geprueftAm: new Date(), geaendertAm: new Date() }).where(eq(wochenbericht.id, r.id));
  await protokolliere(z.akteur, "Wochenbericht als geprüft markiert", r.titel, "bericht");
}

const HQ_URL = () => (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");

/** „Per Mail an Team“: eine Mail je Empfänger:in (keine Sammel-Adressliste), nur Owner und nur mit Bestätigung */
export async function perMail(z: Zugriff, roh: unknown): Promise<{ gesendet: number; fehler: number }> {
  sendenPruefen(z);
  const e = lesen(berichtSendenEingabe, roh);
  const r = await berichtHolen(e.id);
  if (r.mailAm) throw new Eingabefehler("Der Bericht ging schon per Mail ans Team.");
  const weg = berichtMail();
  if (!weg.verbunden()) throw new Eingabefehler("Mail ist noch nicht verbunden (Brevo). Der Bericht wurde nicht gesendet.");
  const empfaenger = await empfaengerListe();
  if (empfaenger.length === 0) throw new Eingabefehler("Es ist keine Empfängerin und kein Empfänger gewählt (Einstellungen).");
  const d = detailVon(r);
  const text = `${d.markdown}\n\nIm HQ ansehen: ${HQ_URL()}/bericht?id=${r.id}\n`;
  let gesendet = 0;
  let fehler = 0;
  for (const p of empfaenger) {
    const erg = await weg.senden(p.email, `Wochenbericht ${r.titel}`, text);
    if (erg.gesendet) gesendet += 1;
    else fehler += 1;
  }
  if (gesendet === 0) throw new Eingabefehler("Die Mail konnte nicht gesendet werden. Bitte versuche es später noch einmal.");
  await db().update(wochenbericht).set({ status: "gesendet", mailAm: new Date(), mailAnzahl: gesendet, gesendetVon: z.konto.id, geaendertAm: new Date() }).where(eq(wochenbericht.id, r.id));
  await protokolliere(z.akteur, "Wochenbericht per Mail an das Team gesendet", `${r.titel}: ${gesendet} Empfänger:in(nen)${fehler ? `, ${fehler} Fehler` : ""}`, "bericht");
  return { gesendet, fehler };
}

/** „In #general posten“: Kurzfassung und Link als Nachricht von Alex, nur Owner und nur mit Bestätigung */
export async function inGeneralPosten(z: Zugriff, roh: unknown): Promise<void> {
  sendenPruefen(z);
  const e = lesen(berichtSendenEingabe, roh);
  const r = await berichtHolen(e.id);
  if (r.chatAm) throw new Eingabefehler("Das wurde schon in #general gepostet.");
  const k = await generalKanal();
  if (!k) throw new Eingabefehler("Den Kanal #general gibt es nicht oder er ist archiviert.");
  if (!darf(z, "chat", "schreiben")) throw new KeinZugriffFehler("Du darfst im Chat nicht schreiben.");
  await beitreten(z, k.id);
  const d = detailVon(r);
  await senden(z, { kanalId: k.id, text: berichtChatText(r.titel, d.daten, `${HQ_URL()}/bericht?id=${r.id}`, r.kommentar), anhangIds: [] });
  await db().update(wochenbericht).set({ status: "gesendet", chatAm: new Date(), gesendetVon: z.konto.id, geaendertAm: new Date() }).where(eq(wochenbericht.id, r.id));
  await protokolliere(z.akteur, "Wochenbericht in #general gepostet", r.titel, "bericht");
}

/** Einstellungen: Zeitpunkt des Entwurfs, Empfänger:innen, sichtbare Abschnitte (Recht „Wochenbericht“ voll) */
export async function einstellungenSpeichern(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(berichtEinstellungenEingabe, roh);
  const empfaenger = [...new Set(e.empfaengerIds)];
  await berichtEinstellungenSpeichern({ versand: e.versand, empfaengerIds: empfaenger, abschnitte: [...new Set(e.abschnitte)] });
  await protokolliere(z.akteur, "Einstellungen des Wochenberichts geändert", `${e.versand}, ${empfaenger.length} Empfänger:innen`, "einstellung");
}
