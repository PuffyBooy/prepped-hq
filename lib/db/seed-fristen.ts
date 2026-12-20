import { count, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { tageDazu } from "../aufgaben-regeln";
import { wienerTag } from "../datum";
import { foerderung, frist, konto } from "./schema";
import type { Unterlage } from "./schema-fristen";

/**
 * Beispiel-Anträge und -Fristen nach entwurf/BRIEF.md (PRE-117 „Antwort an aws“ mit Frist am 18.12.). Alles ERFUNDEN: Die
 * Programmnamen sind Platzhalter, die Beträge stehen als „Beispiel …“ da und sind keine echten Programmwerte. Die Fristen
 * liegen relativ zu heute, damit die 90-Tage-Leiste und Heute auch Wochen später etwas zeigen. Verantwortlich ist Alex
 * (Owner), weil nur Owner und Admin standardmäßig das Recht „Förderungen“ haben. Läuft nur, wenn es noch keinen Antrag gibt.
 */

const u = (liste: [string, boolean][]): Unterlage[] => liste.map(([t, ok]) => ({ t, ok }));

export async function fristenSeed(db: PostgresJsDatabase<Record<string, unknown>>, heute: string = wienerTag()): Promise<{ angelegt: number }> {
  const [da] = await db.select({ n: count() }).from(foerderung);
  if ((da?.n ?? 0) > 0) return { angelegt: 0 };
  const [alex] = await db.select({ id: konto.id }).from(konto).where(eq(konto.email, "alex@prepped.at"));
  const wer = alex?.id ?? null;
  const tag = (n: number) => tageDazu(heute, n);

  const neueFrist = async (titel: string, datum: string, art: "antrag" | "termin", erinnernTage = [7, 1]) => {
    const [f] = await db.insert(frist).values({ titel, datum, art, zustId: wer, erinnernTage }).returning({ id: frist.id });
    return f?.id ?? null;
  };

  const antraege: { stelle: string; programm: string; art: string; betrag: string; status: string; ergebnis?: string; notizen: string; unterlagen: Unterlage[]; frist?: [string, number] }[] = [
    { stelle: "Förderstelle A (Beispiel)", programm: "Gründungsförderung A – Preseed (Beispiel)", art: "foerderung", betrag: "Beispiel: 20.000 €", status: "eingereicht", frist: ["Antwort auf Rückfragen (PRE-117)", 2],
      notizen: "Rückfragen zu KI-Kosten pro Konto und zum Datenschutz bei Minderjährigen. Programmangaben vor Einreichung prüfen.",
      unterlagen: u([["Businessplan 2027", true], ["Finanzplan 3 Jahre", true], ["Lebenslauf Gründer", true], ["Antwort auf Rückfragen", false]]) },
    { stelle: "Veranstalter B (Beispiel)", programm: "Gründungswettbewerb EdTech (Beispiel)", art: "wettbewerb", betrag: "Beispiel: Preisgeld 5.000 €", status: "in_arbeit", frist: ["Einreichschluss Pitch-Video", 5],
      notizen: "Video mit Reel-Material von Mia, Alex spricht. Keine Schüler:innen erkennbar zeigen.",
      unterlagen: u([["Pitch-Deck (10 Folien)", true], ["Pitch-Video", false], ["Teamfoto", true], ["Kurzbeschreibung 1.000 Zeichen", false]]) },
    { stelle: "Förderstelle C (Beispiel)", programm: "Technologieförderung C (Beispiel)", art: "foerderung", betrag: "Beispiel: 50.000 €", status: "in_arbeit", frist: ["Einreichung geplant (Termin prüfen)", 44],
      notizen: "Technik-Teil: KI-Tutor, Lernseiten-Generator. Jonas schreibt Arbeitspakete.",
      unterlagen: u([["Projektbeschreibung", false], ["Arbeitspakete und Zeitplan", false], ["Kostenplan", false], ["Technische Beschreibung", true]]) },
    { stelle: "Anbieter D (Beispiel)", programm: "KI-Credits für Startups (Beispiel)", art: "credits", betrag: "Beispiel: Credits im Wert von 10.000 €", status: "eingereicht", frist: ["Rückmeldung erwartet", 25],
      notizen: "Würde KI-Kosten für mehrere Monate decken.", unterlagen: u([["Firmenangaben", true], ["Kurzbeschreibung Produkt", true]]) },
    { stelle: "Anbieter E (Beispiel)", programm: "Cloud-Credits Startup-Programm (Beispiel)", art: "credits", betrag: "Beispiel: Credits im Wert von 2.000 €", status: "zusage", ergebnis: "Zusage (Beispiel), Gültigkeit prüfen",
      notizen: "Nur für Backups und Tests gedacht, der Hauptserver bleibt der eigene.", unterlagen: u([["Antrag online", true], ["Firmen-Mail bestätigt", true]]) },
    { stelle: "Stadt (Beispiel)", programm: "Bildungsinnovationspreis (Beispiel)", art: "wettbewerb", betrag: "Beispiel: Preisgeld 3.000 €", status: "absage", ergebnis: "Absage, Feedback angefragt",
      notizen: "Jury wollte mehr Belege zur Wirkung an Schulen.", unterlagen: u([["Einreichung", true]]) },
    { stelle: "Agentur F (Beispiel)", programm: "Gründungsförderung F – nächster Call (Beispiel)", art: "foerderung", betrag: "unklar", status: "idee", frist: ["Nächster Call (Termin prüfen)", 60],
      notizen: "Mit Steuerberatung abklären, ob mit anderen Förderungen kombinierbar.", unterlagen: u([["Programmbedingungen lesen", false], ["Kombinierbarkeit klären", false]]) },
    { stelle: "EU (Beispiel)", programm: "EU-Programm für EdTech-Startups (Beispiel)", art: "foerderung", betrag: "unklar", status: "idee",
      notizen: "Von einem Mentor erwähnt. Erst prüfen, ob sich der Aufwand lohnt.", unterlagen: u([["Ausschreibung finden", false]]) },
  ];

  for (const a of antraege) {
    const fristId = a.frist ? await neueFrist(a.frist[0], tag(a.frist[1]), "antrag") : null;
    await db.insert(foerderung).values({ stelle: a.stelle, programm: a.programm, art: a.art, betrag: a.betrag, status: a.status, zustaendigId: wer, fristId, unterlagenJson: a.unterlagen, notizen: a.notizen, ergebnis: a.ergebnis ?? "" });
  }
  await neueFrist("Jahresabschluss an Steuerberatung (Beispiel)", tag(75), "termin");
  await neueFrist("Info-Webinar zur Förderung (Beispiel)", tag(14), "termin", [1]);
  return { angelegt: antraege.length + 2 };
}
