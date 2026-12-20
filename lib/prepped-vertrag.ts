import { z } from "zod";

/**
 * Vertrag zwischen HQ und Prepped (Etappe 6). EINZIGE Quelle für Pfade, Header und JSON-Formen: Das HQ prüft jede Antwort
 * von Prepped mit diesen Schemas, und der Prepped-PR (Routen `/api/intern/hq/…` im Repo PuffyBooy/Prepped) baut genau diese
 * Formen. Lesbar beschrieben in docs/PREPPED-SCHNITTSTELLE.md.
 *
 * Datenschutz im Vertrag selbst (CLAUDE.md):
 * - Keine Felder für Lernseiten, Tutor-Chats, Uploads oder Mail-Adressen. Was nicht im Schema steht, wird beim Prüfen
 *   verworfen (zod entfernt unbekannte Felder), landet also nie im HQ.
 * - Nutzungszahlen eines einzelnen Kontos gibt es nur ab 14 (`nutzung` ist bei „u14“ immer null; das HQ erzwingt das
 *   zusätzlich selbst, siehe `nutzungBereinigen`).
 */

/**
 * 1 = Etappe 6 (Kennzahlen, KI-Kosten, Server, Konten, Datenschutz, Konto-Aktionen).
 * 2 = Version 1 UNVERÄNDERT + Etappe 8 (Meldungen, Schul-Anfragen und -Zugänge, Wünsche, Umfragen, fünf neue Aktionen).
 * Prepped muss beide Versionen im Header `x-hq-vertrag` annehmen; die neuen Routen gibt es erst ab 2.
 */
export const VERTRAG_VERSION = 2;

/** Alle Routen hängen unter diesem Präfix (Prepped sperrt `/api/intern/*` von außen, das HQ ruft intern auf) */
export const PRAEFIX = "/api/intern/hq";

/** Header, die das HQ bei jedem Aufruf mitschickt */
export const KOPF = {
  /** `Bearer <PREPPED_HQ_SCHLUESSEL>`; fehlt oder falsch: 401, Eintrag im Prepped-Protokoll */
  autorisierung: "authorization",
  /** HQ-Konto-ID der Person, die gerade handelt (für das Prepped-Protokoll) */
  akteur: "x-hq-akteur",
  /** Rolle dieser Person im HQ (nur zur Anzeige im Prepped-Protokoll, Prepped entscheidet nicht danach) */
  akteurRolle: "x-hq-rolle",
  /** Zufalls-ID je Aufruf; bei Aktionen zugleich Schutz gegen Doppelausführung (gleiche ID = gleiche Antwort) */
  anfrage: "x-hq-anfrage",
  vertrag: "x-hq-vertrag",
} as const;

// ---------- Hilfen ----------

const zahl = z.number().finite();
const anzahl = z.number().int().min(0);
const iso = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Kein gültiges Datum");
/** Anteil von 0 bis 1 (nicht Prozent) */
const anteil = z.number().min(0).max(1);
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const punkt = z.object({ tag, n: zahl });

/** Jede Antwort von Prepped ist so verpackt: `{ stand, daten }` (Fehler: `{ fehler: { code, text } }` mit passendem Status) */
export const fehlerHuelle = z.object({ fehler: z.object({ code: z.string(), text: z.string().optional() }) });

// ---------- GET /kennzahlen?tage=7|30|90|365 ----------

export const ZEITRAEUME = [7, 30, 90, 365] as const;
export type Zeitraum = (typeof ZEITRAEUME)[number];

export const kennzahlenSchema = z.object({
  zeitraumTage: z.number().int(),
  konten: z.object({ gesamt: anzahl, neu: anzahl, verlauf: z.array(punkt).max(400) }),
  /** aktive Konten (mindestens eine Handlung): heute, 7 und 30 Tage */
  aktiv: z.object({ dau: anzahl, wau: anzahl, mau: anzahl, verlauf: z.array(punkt).max(400) }),
  /** North Star: Konten, die in der Woche mindestens eine Übung aus eigenem hochgeladenem Stoff beantwortet haben */
  northStar: z.object({ wert: anzahl, vorwoche: anzahl.nullable(), verlauf: z.array(z.object({ woche: tag, n: anzahl })).max(60) }),
  retentionW4: anteil.nullable(),
  lernseiten: z.object({ summe: anzahl, verlauf: z.array(punkt).max(400) }),
  uebungen: z.object({ summe: anzahl }),
  /** Anteil der Uploads, nach denen innerhalb von 24 Stunden eine erste Übung beantwortet wurde */
  uploadZuUebung: anteil.nullable(),
  /** KI-Kosten im Zeitraum in Euro und je aktivem Konto (MAU) */
  kiKosten: z.object({ summe: zahl.min(0), jeAktiv: zahl.min(0).nullable() }),
  fehlerrate: anteil.nullable(),
  offeneSchulAnfragen: anzahl,
});
export type Kennzahlen = z.infer<typeof kennzahlenSchema>;

// ---------- GET /ki-kosten ----------

export const kiFunktionSchema = z.object({
  schluessel: z.string().min(1).max(60),
  name: z.string().min(1).max(80),
  aufrufe: anzahl,
  durchschnitt: zahl.min(0),
  summe: zahl.min(0),
  /** Veränderung zur Woche davor (0.31 = +31 %), null wenn es keine Vorwoche gibt */
  trend: zahl.nullable(),
  p50Ms: anzahl.nullable(),
  p95Ms: anzahl.nullable(),
  fehlerrate: anteil,
});

export const kiKostenSchema = z.object({
  waehrung: z.literal("EUR"),
  /** rollierende 7 Tage bis jetzt */
  woche: z.object({ summe: zahl.min(0), vorwoche: zahl.min(0).nullable() }),
  /** je Funktion die Kosten des Tages (für die Tagesgrenzen); Schlüssel wie in `funktionen` */
  heute: z.record(z.string(), zahl.min(0)),
  funktionen: z.array(kiFunktionSchema).max(40),
  tage: z.array(z.object({ tag, summe: zahl.min(0) })).max(120),
  /** Kosten je Kalendermonat (Grundlage für „Ausgaben“) */
  monate: z.array(z.object({ monat: z.string().regex(/^\d{4}-\d{2}$/), summe: zahl.min(0) })).max(36),
  fehlgeschlagen: z.object({
    anzahl7Tage: anzahl,
    letzte: z.array(z.object({ zeit: iso, funktion: z.string().max(80), grund: z.string().max(200) })).max(10),
  }),
});
export type KiKosten = z.infer<typeof kiKostenSchema>;

// ---------- GET /server ----------

export const ampel = z.enum(["ok", "warnung", "kritisch", "unbekannt"]);
export type Ampel = z.infer<typeof ampel>;
const messwert = z.object({ prozent: z.number().min(0).max(100), verlauf24h: z.array(z.number().min(0).max(100)).max(300) });

export const serverSchema = z.object({
  server: z.object({ name: z.string().max(80), beschreibung: z.string().max(200).optional() }),
  installationen: z
    .array(
      z.object({
        schluessel: z.string().max(40),
        name: z.string().max(80),
        rolle: z.string().max(120),
        status: ampel,
        version: z.string().max(60).nullable(),
        uptime30Tage: anteil.nullable(),
        antwortMs: anzahl.nullable(),
        letztesUpdate: iso.nullable(),
      }),
    )
    .max(10),
  auslastung: z.object({ cpu: messwert, ram: messwert, platte: messwert }).nullable(),
  container: z.array(z.object({ name: z.string().max(80), bild: z.string().max(120), status: ampel, statusText: z.string().max(60), ramMb: anzahl.nullable(), neustarts: anzahl })).max(40),
  updates: z
    .array(z.object({ zeit: iso, stand: z.string().max(40), aenderung: z.string().max(200), pruefungen: z.string().max(80), dauerSek: anzahl.nullable(), ergebnis: z.enum(["ok", "zurueck", "fehler"]) }))
    .max(30),
  backups: z.object({ letztes: z.object({ zeit: iso, groesseMb: zahl.min(0), offsite: z.boolean() }).nullable() }),
  dienste: z.array(z.object({ name: z.string().max(40), status: ampel, text: z.string().max(120) })).max(12),
});
export type ServerStatus = z.infer<typeof serverSchema>;

// ---------- GET /konten?suche=&rolle=&alter=&status=&schulform=&seite=&sortierung= ----------

export const KONTO_ROLLEN = ["schueler", "lehrkraft", "schul_admin"] as const;
export const ALTERSGRUPPEN = ["u14", "ab14", "ab18"] as const;
export const KONTO_STATUS = ["aktiv", "gesperrt", "loeschung_angefragt", "geloescht"] as const;
export const SCHULFORMEN = ["AHS", "HTL", "HAK", "ohne"] as const;
export const SORTIERUNGEN = ["zuletzt", "neu", "name"] as const;

export const kontoZeileSchema = z.object({
  /** Prepped-Konto-ID (nur als Verweis, `prepped_konto_ref`) */
  id: z.string().min(1).max(80),
  /** öffentliche Nummer, z. B. „#2481“ */
  nummer: z.string().max(20),
  benutzername: z.string().max(60),
  rolle: z.enum(KONTO_ROLLEN),
  altersgruppe: z.enum(ALTERSGRUPPEN),
  status: z.enum(KONTO_STATUS),
  schule: z.object({ id: z.string().max(80), name: z.string().max(120), form: z.enum(SCHULFORMEN) }).nullable(),
  plan: z.string().max(30),
  seit: iso,
  zuletztAktiv: iso.nullable(),
});
export type KontoZeile = z.infer<typeof kontoZeileSchema>;

export const kontenSchema = z.object({ gesamt: anzahl, seite: z.number().int().min(1), proSeite: z.number().int().min(1).max(100), konten: z.array(kontoZeileSchema).max(100) });
export type Konten = z.infer<typeof kontenSchema>;

// ---------- GET /konten/{id} ----------

/** Nutzung eines Kontos: NUR Zahlen. Bei „u14“ ist das ganze Feld null. */
export const nutzungSchema = z.object({
  lernseiten: anzahl,
  uebungen: anzahl,
  uploads: anzahl,
  tutorAnfragenWoche: anzahl,
  tutorLimitTag: anzahl,
  tutorHeute: anzahl,
});

export const kontoDetailSchema = kontoZeileSchema.extend({
  nutzung: nutzungSchema.nullable(),
  /** Gibt es gerade eine Notfall-Einsicht für dieses Konto? (nur der Hinweis, nie Inhalte) */
  notfallEinsichtAktiv: z.boolean(),
});
export type KontoDetail = z.infer<typeof kontoDetailSchema>;

/** Datenschutz im HQ erzwingen, auch wenn Prepped versehentlich mehr schickt: unter 14 keine Nutzungsdaten */
export function nutzungBereinigen(k: KontoDetail): KontoDetail {
  return k.altersgruppe === "u14" ? { ...k, nutzung: null } : k;
}

// ---------- GET /datenschutz-anfragen ----------

export const DS_ARTEN = ["auskunft", "export", "loeschung", "berichtigung"] as const;
export const DS_STATUS = ["offen", "in_arbeit", "erledigt"] as const;

export const datenschutzSchema = z.object({
  anfragen: z
    .array(
      z.object({
        /** Prepped-ID der Anfrage */
        id: z.string().min(1).max(80),
        art: z.enum(DS_ARTEN),
        eingang: iso,
        status: z.enum(DS_STATUS),
        erledigtAm: iso.nullable(),
        kontoId: z.string().max(80).nullable(),
        kontoNummer: z.string().max(20).nullable(),
        /** Die Identität wird nur über die Konto-Mail geprüft; unter 14 über die Eltern-Mail */
        identitaetGeprueft: z.boolean(),
        unter14: z.boolean(),
      }),
    )
    .max(200),
});
export type Datenschutz = z.infer<typeof datenschutzSchema>;

// ---------- POST /aktionen/{name} ----------

export const AKTIONEN = ["passwort-link", "sperren", "entsperren", "tutor-limit", "notfall-einsicht-start", "notfall-einsicht-ende"] as const;
export type AktionsName = (typeof AKTIONEN)[number];

/** Eingabe jeder Aktion (Body, JSON). `grund` ist bei sperren, entsperren und Notfall-Einsicht Pflicht (mind. 10 Zeichen). */
export const aktionEingabeSchema = z.object({
  kontoId: z.string().min(1).max(80),
  grund: z.string().trim().min(10).max(500).optional(),
  /** nur tutor-limit: neue Anfragen pro Tag */
  tutorLimitTag: z.number().int().min(0).max(500).optional(),
  /** nur notfall-einsicht-start: wie lange, in Minuten */
  dauerMin: z.number().int().min(5).max(120).optional(),
});
export type AktionEingabe = z.infer<typeof aktionEingabeSchema>;

export const aktionAntwortSchema = z.object({
  ok: z.literal(true),
  /** nur notfall-einsicht-start: Prepped-ID der Einsicht, Ablauf und der Pfad im Prepped-Admin. Das HQ zeigt nie Inhalte, nur diesen Verweis. */
  einsichtId: z.string().max(80).optional(),
  bis: iso.optional(),
  adminPfad: z.string().regex(/^\/[^\s]*$/).max(300).optional(),
});
export type AktionAntwort = z.infer<typeof aktionAntwortSchema>;

export const PFADE = {
  kennzahlen: `${PRAEFIX}/kennzahlen`,
  kiKosten: `${PRAEFIX}/ki-kosten`,
  server: `${PRAEFIX}/server`,
  konten: `${PRAEFIX}/konten`,
  konto: (id: string) => `${PRAEFIX}/konten/${encodeURIComponent(id)}`,
  datenschutz: `${PRAEFIX}/datenschutz-anfragen`,
  aktion: (name: AktionsName) => `${PRAEFIX}/aktionen/${name}`,
} as const;


// =====================================================================================================================
// Version 2 (Etappe 8): Meldungen, Schulen, Wünsche, Umfragen. Weiter gilt: keine Inhalte, keine Namen von Schüler:innen,
// keine Mail-Adressen von Schüler:innen. Schulkontakte (Lehrkräfte, Schulleitung) sind Geschäftskontakte und stehen nur in
// den Schul-Anfragen.
// =====================================================================================================================

// ---------- GET /meldungen?status=&nurVorpruefung= ----------

export const MELDUNG_ARTEN = ["lernseite", "upload", "kommentar", "name", "tutor_antwort"] as const;
export const MELDUNG_STATUS = ["offen", "in_pruefung", "entschieden"] as const;
export const MELDER_ROLLEN = ["schueler", "lehrkraft", "schul_admin", "system"] as const;
export const MELDUNG_ENTSCHEIDUNGEN = ["freigeben", "ausblenden", "loeschen", "verwarnen", "an_admin"] as const;
export type MeldungEntscheidung = (typeof MELDUNG_ENTSCHEIDUNGEN)[number];

/** Eine Meldung. Bewusst OHNE Inhalt: Den sieht man nur im Prepped-Admin (`adminPfad`), dort mit Grund und Protokoll. */
export const meldungSchema = z.object({
  /** Prepped-ID (nur als Verweis) */
  id: z.string().min(1).max(80),
  /** lesbare Nummer, z. B. „M-1042“ */
  nummer: z.string().max(20),
  art: z.enum(MELDUNG_ARTEN),
  /** vom Melder gewählter Grund (Auswahlliste, kein Freitext), z. B. „Beleidigung“ */
  grund: z.string().max(120),
  von: z.enum(MELDER_ROLLEN),
  schule: z.object({ name: z.string().max(120), form: z.enum(SCHULFORMEN) }).nullable(),
  gemeldetAm: iso,
  status: z.enum(MELDUNG_STATUS),
  /** Die automatische Vorprüfung hat den Inhalt schon gesperrt (z. B. Upload): kommt in der Liste zuerst */
  vorpruefungGesperrt: z.boolean(),
  /** Pfad im Prepped-Admin, wo man den Inhalt ansehen kann (beginnt mit /) */
  adminPfad: z.string().regex(/^\/[^\s]*$/).max(300),
});
export type Meldung = z.infer<typeof meldungSchema>;
export const meldungenSchema = z.object({ meldungen: z.array(meldungSchema).max(300) });
export type Meldungen = z.infer<typeof meldungenSchema>;

// ---------- GET /schul-anfragen, GET /schul-zugaenge ----------

export const CRM_SCHULFORMEN = ["AHS", "HTL", "HAK", "BORG", "andere"] as const;

export const schulAnfrageSchema = z.object({
  id: z.string().min(1).max(80),
  schule: z.string().max(160),
  ort: z.string().max(100),
  schulform: z.enum(CRM_SCHULFORMEN),
  bundesland: z.string().max(40),
  /** Ansprechperson der Schule (Lehrkraft oder Leitung, Geschäftskontakt) */
  ansprechperson: z.string().max(100),
  funktion: z.string().max(100),
  kontaktMail: z.string().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  nachricht: z.string().max(1000),
  klassen: anzahl.nullable(),
  eingang: iso,
  /** Gibt es die Schule in Prepped schon? Nur die ID als Verweis. */
  preppedSchuleId: z.string().max(80).nullable(),
});
export type SchulAnfrage = z.infer<typeof schulAnfrageSchema>;
export const schulAnfragenSchema = z.object({ anfragen: z.array(schulAnfrageSchema).max(200) });
export type SchulAnfragen = z.infer<typeof schulAnfragenSchema>;

/** Schul-Zugänge: NUR Summen je Schule, nie Personen */
export const schulZugangSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(160),
  form: z.enum(CRM_SCHULFORMEN),
  zugangscode: z.string().max(40),
  klassen: anzahl,
  lizenzBis: tag.nullable(),
  nutzerAktiv: anzahl,
  nutzerGesamt: anzahl,
});
export type SchulZugang = z.infer<typeof schulZugangSchema>;
export const schulZugaengeSchema = z.object({ schulen: z.array(schulZugangSchema).max(500) });
export type SchulZugaenge = z.infer<typeof schulZugaengeSchema>;

// ---------- GET /wuensche ----------

export const WUNSCH_ROLLEN = ["schueler", "lehrkraft", "schul_admin", "unbekannt"] as const;

/** Ein Wunsch aus dem Feedback in Prepped: anonym, nur Text, Rolle, Stimmen (keine Konto-ID, kein Name) */
export const wunschSchema = z.object({
  id: z.string().min(1).max(80),
  text: z.string().min(1).max(600),
  rolle: z.enum(WUNSCH_ROLLEN),
  stimmen: anzahl,
  zeit: iso,
});
export type PreppedWunsch = z.infer<typeof wunschSchema>;
export const wuenscheSchema = z.object({ wuensche: z.array(wunschSchema).max(500) });
export type PreppedWuensche = z.infer<typeof wuenscheSchema>;

// ---------- Umfragen: GET /umfragen und POST /aktionen/umfrage-anlegen ----------

export const ZIELGRUPPEN = ["schueler_ab14", "lehrkraefte", "alle_ab14"] as const;
export const AUSLOESER = ["nach_erster_lernseite", "nach_tutor_chat", "nach_7_tagen", "beim_abmelden"] as const;
export const FRAGE_TYPEN = ["skala", "auswahl", "freitext"] as const;
export const UMFRAGE_STATUS = ["entwurf", "aktiv", "pausiert", "beendet"] as const;
export const MAX_FRAGEN = 3;
export const MINDESTALTER_UMFRAGE = 14;
export const LOESCHUNG_MONATE = 12;
export const UMFRAGE_SPERRE_TAGE = 14;

/**
 * Die Regeln, die in JEDER Umfrage gelten und im Vertrag als feste Werte stehen (`z.literal`): Eine Umfrage, die sie verletzt, kann
 * das HQ weder senden noch von Prepped annehmen. Zielgruppen unter 14 gibt es in `ZIELGRUPPEN` gar nicht.
 */
export const umfrageRegelnSchema = z.object({
  mindestAlter: z.literal(MINDESTALTER_UMFRAGE),
  nurMitZustimmung: z.literal(true),
  anonym: z.literal(true),
  aufbewahrungMonate: z.literal(LOESCHUNG_MONATE),
  /** höchstens eine Umfrage pro Person in diesem Zeitraum (setzt Prepped durch) */
  proPersonSperreTage: z.literal(UMFRAGE_SPERRE_TAGE),
});
export const UMFRAGE_REGELN = { mindestAlter: 14, nurMitZustimmung: true, anonym: true, aufbewahrungMonate: 12, proPersonSperreTage: 14 } as const;

export const frageEingabeSchema = z.object({
  typ: z.enum(FRAGE_TYPEN),
  text: z.string().trim().min(3, "Die Frage ist zu kurz.").max(160),
  /** nur bei „auswahl“: 2 bis 6 Antworten */
  optionen: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
}).superRefine((f, ctx) => {
  if (f.typ === "auswahl" && (f.optionen?.length ?? 0) < 2) ctx.addIssue({ code: "custom", path: ["optionen"], message: "Eine Auswahl braucht mindestens 2 Antworten." });
  if (f.typ !== "auswahl" && f.optionen?.length) ctx.addIssue({ code: "custom", path: ["optionen"], message: "Nur eine Auswahl hat Antworten." });
});

export const umfrageEingabeSchema = z.object({
  name: z.string().trim().min(3, "Der Name ist zu kurz.").max(100),
  fragen: z.array(frageEingabeSchema).min(1, "Mindestens eine Frage.").max(MAX_FRAGEN, `Höchstens ${MAX_FRAGEN} Fragen.`),
  ausloeser: z.enum(AUSLOESER),
  zielgruppe: z.enum(ZIELGRUPPEN),
  /** höchstens so viel Anteil der Zielgruppe wird gefragt (0.01 bis 1) */
  anteilMax: z.number().min(0.01).max(1),
  laufzeitTage: z.number().int().min(1).max(90),
  /** „Als Entwurf“ oder „Starten“ */
  status: z.enum(["entwurf", "aktiv"]),
}).extend(umfrageRegelnSchema.shape);
export type UmfrageEingabe = z.infer<typeof umfrageEingabeSchema>;

const ergebnisSchema = z.discriminatedUnion("typ", [
  /** Skala 1 bis 5: Anzahl je Wert (Index 0 = Wert 1) */
  z.object({ typ: z.literal("skala"), verteilung: z.array(anzahl).length(5), schnitt: zahl.min(1).max(5).nullable() }),
  z.object({ typ: z.literal("auswahl"), optionen: z.array(z.object({ text: z.string().max(60), n: anzahl })).max(6) }),
  /** Freitext: anonym, ohne Zuordnung. Das HQ zeigt ihn nur Rollen mit Recht „Umfragen“ voll. */
  z.object({ typ: z.literal("freitext"), antworten: z.array(z.string().max(500)).max(50) }),
]);
export type UmfrageErgebnis = z.infer<typeof ergebnisSchema>;

export const umfrageSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(100),
  ausloeser: z.enum(AUSLOESER),
  zielgruppe: z.enum(ZIELGRUPPEN),
  anteilMax: z.number().min(0).max(1),
  von: iso.nullable(),
  bis: iso.nullable(),
  status: z.enum(UMFRAGE_STATUS),
  /** wie vielen die Umfrage gezeigt wurde, wie viele geantwortet haben */
  gezeigt: anzahl,
  antworten: anzahl,
  fragen: z.array(z.object({ typ: z.enum(FRAGE_TYPEN), text: z.string().max(160), ergebnis: ergebnisSchema })).max(MAX_FRAGEN),
}).extend(umfrageRegelnSchema.shape);
export type PreppedUmfrage = z.infer<typeof umfrageSchema>;
export const umfragenSchema = z.object({ umfragen: z.array(umfrageSchema).max(100) });
export type PreppedUmfragen = z.infer<typeof umfragenSchema>;

// ---------- POST /aktionen/{name} (Version 2) ----------

export const AKTIONEN_V2 = ["meldung-entscheiden", "schul-zugang-verlaengern", "wunsch-live", "umfrage-anlegen", "umfrage-status"] as const;
export type AktionV2Name = (typeof AKTIONEN_V2)[number];

const grundText = z.string().trim().min(10, "Bitte gib einen Grund an (mindestens 10 Zeichen).").max(500);

/** Entscheidung über eine Meldung. Außer „freigeben“ ist ein Grund Pflicht (steht in beiden Protokollen). `antwort`: Mitteilung in der App an die meldende Person, ohne Angaben zu anderen. */
export const meldungEntscheidenEingabeSchema = z.object({
  meldungId: z.string().min(1).max(80),
  entscheidung: z.enum(MELDUNG_ENTSCHEIDUNGEN),
  grund: grundText.optional(),
  antwort: z.string().trim().max(600).optional(),
}).superRefine((e, ctx) => {
  if (e.entscheidung !== "freigeben" && !e.grund) ctx.addIssue({ code: "custom", path: ["grund"], message: "Bitte gib einen Grund an (mindestens 10 Zeichen)." });
});
export type MeldungEntscheidenEingabe = z.infer<typeof meldungEntscheidenEingabeSchema>;

export const LIZENZ_HOECHSTENS = "2028-08-31";
/** Der neue Stand (`lizenzBis`) wird im HQ berechnet (+6 Monate, höchstens 31.8.2028); Prepped muss alles darüber ablehnen. */
export const schulZugangVerlaengernEingabeSchema = z.object({
  schuleId: z.string().min(1).max(80),
  lizenzBis: tag.refine((t) => t <= LIZENZ_HOECHSTENS, `Höchstens bis ${LIZENZ_HOECHSTENS}.`),
  grund: grundText.optional(),
});
export type SchulZugangVerlaengernEingabe = z.infer<typeof schulZugangVerlaengernEingabeSchema>;

/** „Wunsch ist live“: Prepped zeigt den Konten, die gestimmt haben, einen Hinweis. Keine Mail, keine Namen zurück ans HQ. */
export const wunschLiveEingabeSchema = z.object({ wunschId: z.string().min(1).max(80), text: z.string().trim().min(3).max(200) });
export type WunschLiveEingabe = z.infer<typeof wunschLiveEingabeSchema>;

export const umfrageStatusEingabeSchema = z.object({ umfrageId: z.string().min(1).max(80), status: z.enum(["aktiv", "pausiert", "beendet"]) });
export type UmfrageStatusEingabe = z.infer<typeof umfrageStatusEingabeSchema>;

export const aktionAntwortV2Schema = z.object({
  ok: z.literal(true),
  /** schul-zugang-verlaengern: das neue Datum, wie es Prepped gespeichert hat */
  lizenzBis: tag.optional(),
  /** wunsch-live: wie vielen Konten der Hinweis gezeigt wird (nur die Zahl) */
  empfaenger: anzahl.optional(),
  /** umfrage-anlegen: Prepped-ID der neuen Umfrage */
  umfrageId: z.string().max(80).optional(),
});
export type AktionAntwortV2 = z.infer<typeof aktionAntwortV2Schema>;

export const PFADE_V2 = {
  meldungen: `${PRAEFIX}/meldungen`,
  schulAnfragen: `${PRAEFIX}/schul-anfragen`,
  schulZugaenge: `${PRAEFIX}/schul-zugaenge`,
  wuensche: `${PRAEFIX}/wuensche`,
  umfragen: `${PRAEFIX}/umfragen`,
  aktion: (name: AktionV2Name) => `${PRAEFIX}/aktionen/${name}`,
} as const;
