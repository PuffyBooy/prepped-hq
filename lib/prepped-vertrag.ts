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

export const VERTRAG_VERSION = 1;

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
