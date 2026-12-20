import { count, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { tageDazu } from "../aufgaben-regeln";
import { wienerTag } from "../datum";
import { frist, konto, roadmapThema, schuleKontakt, schuleVerlauf, wunsch } from "./schema";
import { kennzahlSpeicher } from "./schema-prepped";

/**
 * Beispieldaten für Meldungen, Schulen, Roadmap & Wünsche und Umfragen (Etappe 8, nur beim Entwickeln, `npm run seed`). Alles erfunden
 * (entwurf/BRIEF.md), nie echte Schüler- oder Schuldaten.
 * - Was in Prepped liegt (Meldungen, Schulanfragen, Zugänge, Umfragen) steht mit `beispiel = true` im Zwischenspeicher: Die Seiten zeigen
 *   „Beispieldaten“ und ersetzen sie sofort durch echte Daten, sobald Prepped verbunden ist. Ändern lässt sich daran nichts (die Aktionen
 *   brauchen die Verbindung).
 * - Wünsche aus Prepped bekommen eine ID mit „beispiel-“; der Abgleich löscht sie, sobald Prepped antwortet.
 * - Das Schul-CRM, die Roadmap-Themen und eigene Wünsche gehören dem HQ und sind einfache Beispiel-Einträge.
 */

const vor = (stunden: number, jetzt: Date) => new Date(jetzt.getTime() - stunden * 3_600_000).toISOString();
const REGELN = { mindestAlter: 14, nurMitZustimmung: true, anonym: true, aufbewahrungMonate: 12, proPersonSperreTage: 14 };

export function beispielSnapshots(jetzt: Date): Record<string, unknown> {
  return {
    meldungen: { meldungen: [
      { id: "beispiel-m-1", nummer: "M-1042", art: "upload", grund: "Unangemessener Inhalt", von: "system", schule: { name: "Muster-Gymnasium", form: "AHS" }, gemeldetAm: vor(5, jetzt), status: "offen", vorpruefungGesperrt: true, adminPfad: "/admin/meldungen/beispiel-m-1" },
      { id: "beispiel-m-2", nummer: "M-1043", art: "kommentar", grund: "Beleidigung", von: "schueler", schule: null, gemeldetAm: vor(21, jetzt), status: "offen", vorpruefungGesperrt: false, adminPfad: "/admin/meldungen/beispiel-m-2" },
    ] },
    "schul-anfragen": { anfragen: [
      { id: "beispiel-sa-1", schule: "BORG Beispielstadt", ort: "Beispielstadt", schulform: "BORG", bundesland: "Steiermark", ansprechperson: "Frau Muster", funktion: "Lehrerin Deutsch", kontaktMail: "muster@borg-beispiel.example", nachricht: "Wir möchten Prepped im Frühjahr testen.", klassen: 3, eingang: vor(30, jetzt), preppedSchuleId: null },
    ] },
    "schul-zugaenge": { schulen: [
      { id: "beispiel-ps-1", name: "Muster-Gymnasium", form: "AHS", zugangscode: "MUSTER-27", klassen: 6, lizenzBis: "2027-08-31", nutzerAktiv: 120, nutzerGesamt: 168 },
    ] },
    umfragen: { umfragen: [
      { id: "beispiel-u-1", name: "Wie gefällt dir der Tutor?", ausloeser: "nach_tutor_chat", zielgruppe: "schueler_ab14", anteilMax: 0.1, von: vor(240, jetzt), bis: vor(-96, jetzt), status: "aktiv", gezeigt: 400, antworten: 120, ...REGELN,
        fragen: [
          { typ: "skala", text: "Wie hilfreich war der Tutor?", ergebnis: { typ: "skala", verteilung: [5, 10, 30, 45, 30], schnitt: 3.8 } },
          { typ: "freitext", text: "Was fehlt dir?", ergebnis: { typ: "freitext", antworten: ["Mehr Beispiele bitte.", "Eine Lernkarten-Funktion."] } },
        ] },
    ] },
  };
}

export async function bereicheSeed(db: PostgresJsDatabase<Record<string, unknown>>, jetzt: Date = new Date()): Promise<{ angelegt: number }> {
  let n = 0;
  const stand = jetzt;
  for (const [schluessel, wert] of Object.entries(beispielSnapshots(jetzt))) {
    const neu = await db.insert(kennzahlSpeicher).values({ schluessel, wertJson: JSON.stringify(wert), stand, beispiel: true }).onConflictDoNothing({ target: kennzahlSpeicher.schluessel }).returning({ id: kennzahlSpeicher.id });
    n += neu.length;
  }
  const [da] = await db.select({ n: count() }).from(schuleKontakt);
  if ((da?.n ?? 0) > 0) return { angelegt: n };

  const heute = wienerTag(jetzt);
  const [alex] = await db.select({ id: konto.id }).from(konto).where(eq(konto.email, "alex@prepped.at"));
  const wer = alex?.id ?? null;
  const schulen: { name: string; ort: string; form: string; land: string; person: string; funktion: string; status: string; quelle: string; schritt: string; tage: number }[] = [
    { name: "Muster-Gymnasium", ort: "Wien", form: "AHS", land: "Wien", person: "Frau Beispiel", funktion: "Lehrerin Englisch", status: "partner", quelle: "empfehlung", schritt: "Verlängerung besprechen", tage: 40 },
    { name: "Muster-HTL", ort: "Graz", form: "HTL", land: "Steiermark", person: "Herr Probe", funktion: "Abteilungsvorstand", status: "testphase", quelle: "messe", schritt: "Feedback-Gespräch", tage: 3 },
    { name: "Beispiel-HAK", ort: "Linz", form: "HAK", land: "Oberösterreich", person: "Frau Test", funktion: "Direktorin", status: "erstgespraech", quelle: "formular", schritt: "Angebot schicken", tage: -1 },
    { name: "Test-BORG", ort: "Salzburg", form: "BORG", land: "Salzburg", person: "Herr Demo", funktion: "Lehrer Informatik", status: "pausiert", quelle: "mail", schritt: "", tage: 0 },
  ];
  for (const s of schulen) {
    let fristId: string | null = null;
    if (s.schritt) {
      const [f] = await db.insert(frist).values({ titel: `Schule ${s.name}: ${s.schritt}`, datum: tageDazu(heute, s.tage), art: "termin", zustId: wer, erinnernTage: [1, 0] }).returning({ id: frist.id });
      fristId = f?.id ?? null;
    }
    const [k] = await db.insert(schuleKontakt).values({
      name: s.name, ort: s.ort, schulform: s.form, bundesland: s.land, ansprechperson: s.person, funktion: s.funktion, kontaktMail: "kontakt@schule-beispiel.example", quelle: s.quelle, status: s.status,
      zustId: wer, naechsterSchritt: s.schritt, faellig: s.schritt ? tageDazu(heute, s.tage) : null, fristId, preppedSchuleId: s.name === "Muster-Gymnasium" ? "beispiel-ps-1" : null,
    }).returning({ id: schuleKontakt.id });
    if (k) await db.insert(schuleVerlauf).values({ schuleKontaktId: k.id, art: "notiz", text: "Beispiel-Eintrag: erstes Telefonat, Interesse an einer Testphase.", autorId: wer });
  }

  const themen = [
    { titel: "Schul-Zugänge vereinfachen", zeitraum: "2027-Q1", status: "laufend" },
    { titel: "Lernkarten und Export", zeitraum: "2027-Q2", status: "geplant" },
    { titel: "Klassenübersicht für Lehrkräfte", zeitraum: "2027-Q3", status: "geplant" },
  ];
  const ids: string[] = [];
  for (const t of themen) { const [r] = await db.insert(roadmapThema).values({ ...t, zustId: wer }).returning({ id: roadmapThema.id }); if (r) ids.push(r.id); }
  await db.insert(wunsch).values([
    { text: "Ich möchte Lernkarten exportieren können.", rolle: "schueler", quelle: "feedback", stimmen: 42, externId: "beispiel-w-1", themaId: ids[1] ?? null, status: "geplant" },
    { text: "Eine Klassenübersicht für Lehrkräfte.", rolle: "lehrkraft", quelle: "feedback", stimmen: 17, externId: "beispiel-w-2" },
    { text: "Dunkler Modus auch in der App.", rolle: "schueler", quelle: "feedback", stimmen: 9, externId: "beispiel-w-3" },
    { text: "Schulen wünschen sich eine Sammelrechnung (Beispiel).", rolle: "team", quelle: "schule", stimmen: 0 },
  ]);
  return { angelegt: n + schulen.length + themen.length + 4 };
}
