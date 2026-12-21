import { sql } from "drizzle-orm";
import { date, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { aufgabe } from "./schema-aufgaben";
import { frist } from "./schema-fristen";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 8: Meldungen, Schulen (CRM), Roadmap & Wünsche. Umfragen und ihre Antworten bleiben ganz in Prepped (docs/ARCHITEKTUR.md:
 * „Nicht in der HQ-Datenbank: … Umfrage-Antworten, Meldungen selbst“), darum gibt es dafür hier keine Tabelle.
 * - `meldung_bearbeitung`: NUR Verweis auf die Prepped-Meldung + was das Team damit gemacht hat (übernommen von, entschieden, Grund).
 *   Weder Inhalt noch Konto. `gemeldet_am` steht hier, damit der Worker die 24-Stunden-Frist ohne Prepped-Aufruf überwachen kann.
 * - `schule_kontakt`, `schule_verlauf`: Schul-CRM (Geschäftskontakte der Schulen, keine Schüler:innen). Der nächste Schritt hängt
 *   über `frist_id` an einer normalen Frist (Tabelle `frist`): So erinnern der vorhandene Worker (lib/fristen/erinnern.ts) und die
 *   Karte „Fristen“ auf Heute, ohne zweite Erinnerungs-Logik.
 * - `schule_anfrage_entscheidung`: Was das Team mit einer Anfrage aus Prepped (`schul_anfrage`, nur gelesen) gemacht hat.
 * - `roadmap_thema`, `roadmap_thema_aufgabe`: Themen nach Zeitraum, Fortschritt aus den verknüpften HQ-Aufgaben.
 * - `wunsch`: Nutzerwünsche, anonym (Text, Rolle, Stimmen). Abweichung von docs/ARCHITEKTUR.md: dazu `extern_id` (Prepped-ID, macht
 *   den Import doppelt-sicher), `live_gemeldet_am` und `erfasst_von`.
 */

export const meldungBearbeitung = pgTable(
  "meldung_bearbeitung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    preppedMeldungRef: text("prepped_meldung_ref").notNull(),
    /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
    installation: text("installation").notNull().default("prepped"),
    nummer: text("nummer").notNull().default(""),
    gemeldetAm: zeit("gemeldet_am").notNull(),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    uebernommenAm: zeit("uebernommen_am"),
    /** freigeben | ausblenden | loeschen | verwarnen | an_admin */
    entscheidung: text("entscheidung"),
    entschiedenAm: zeit("entschieden_am"),
    entschiedenVon: uuid("entschieden_von").references(() => konto.id, { onDelete: "set null" }),
    grund: text("grund"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("meldung_bearbeitung_zust_idx").on(t.zustId), uniqueIndex("meldung_bearbeitung_ref_idx").on(t.installation, t.preppedMeldungRef)],
);

export const schuleKontakt = pgTable(
  "schule_kontakt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Verweis auf die Schule in Prepped (nur die ID) */
    preppedSchuleId: text("prepped_schule_id"),
    /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
    installation: text("installation").notNull().default("prepped"),
    schulAnfrageId: text("schul_anfrage_id"),
    name: text("name").notNull(),
    ort: text("ort").notNull().default(""),
    /** AHS | HTL | HAK | BORG | andere */
    schulform: text("schulform").notNull().default("andere"),
    bundesland: text("bundesland").notNull().default(""),
    ansprechperson: text("ansprechperson").notNull().default(""),
    funktion: text("funktion").notNull().default(""),
    kontaktMail: text("kontakt_mail").notNull().default(""),
    /** formular | mail | messe | empfehlung */
    quelle: text("quelle").notNull().default("formular"),
    /** neu | angefragt | erstgespraech | testphase | partner | pausiert */
    status: text("status").notNull().default("angefragt"),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    naechsterSchritt: text("naechster_schritt").notNull().default(""),
    faellig: date("faellig", { mode: "string" }),
    fristId: uuid("frist_id").references(() => frist.id, { onDelete: "set null" }),
    /** Gespräch im Postfach zu dieser Schule (Anfrage aus Prepped oder Mail) */
    postfachGespraechId: uuid("postfach_gespraech_id"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [
    index("schule_kontakt_status_idx").on(t.status),
    uniqueIndex("schule_kontakt_anfrage_idx").on(t.installation, t.schulAnfrageId).where(sql`${t.schulAnfrageId} is not null`),
    uniqueIndex("schule_kontakt_prepped_idx").on(t.installation, t.preppedSchuleId).where(sql`${t.preppedSchuleId} is not null`),
  ],
);

export const schuleVerlauf = pgTable(
  "schule_verlauf",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schuleKontaktId: uuid("schule_kontakt_id").notNull().references(() => schuleKontakt.id, { onDelete: "cascade" }),
    /** notiz | anruf | mail | status | system */
    art: text("art").notNull().default("notiz"),
    text: text("text").notNull(),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [index("schule_verlauf_schule_idx").on(t.schuleKontaktId, t.zeit)],
);

export const schuleAnfrageEntscheidung = pgTable(
  "schule_anfrage_entscheidung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    anfrageRef: text("anfrage_ref").notNull(),
    installation: text("installation").notNull().default("prepped"),
    /** offen (nur zugewiesen) | uebernommen | abgelehnt */
    entscheidung: text("entscheidung").notNull().default("offen"),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    schuleKontaktId: uuid("schule_kontakt_id").references(() => schuleKontakt.id, { onDelete: "set null" }),
    grund: text("grund"),
    vonId: uuid("von_id").references(() => konto.id, { onDelete: "set null" }),
    am: zeit("am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("schule_anfrage_entscheidung_ref_idx").on(t.installation, t.anfrageRef)],
);

export const roadmapThema = pgTable("roadmap_thema", {
  id: uuid("id").primaryKey().defaultRandom(),
  titel: text("titel").notNull(),
  beschreibung: text("beschreibung").notNull().default(""),
  /** Quartal, z. B. „2027-Q1“ */
  zeitraum: text("zeitraum").notNull(),
  /** geplant | laufend | fertig */
  status: text("status").notNull().default("geplant"),
  zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

export const roadmapThemaAufgabe = pgTable(
  "roadmap_thema_aufgabe",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    themaId: uuid("thema_id").notNull().references(() => roadmapThema.id, { onDelete: "cascade" }),
    aufgabeId: uuid("aufgabe_id").notNull().references(() => aufgabe.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("roadmap_thema_aufgabe_eindeutig").on(t.themaId, t.aufgabeId)],
);

export const wunsch = pgTable(
  "wunsch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    text: text("text").notNull(),
    /** schueler | lehrkraft | schul_admin | unbekannt | team */
    rolle: text("rolle").notNull().default("unbekannt"),
    /** feedback (Prepped) | mail | schule | umfrage | team */
    quelle: text("quelle").notNull().default("team"),
    stimmen: integer("stimmen").notNull().default(0),
    /** neu | geprueft | geplant | abgelehnt | live */
    status: text("status").notNull().default("neu"),
    themaId: uuid("thema_id").references(() => roadmapThema.id, { onDelete: "set null" }),
    aufgabeId: uuid("aufgabe_id").references(() => aufgabe.id, { onDelete: "set null" }),
    begruendung: text("begruendung"),
    /** Prepped-ID des Wunsches (nur Quelle feedback): so wird nichts doppelt übernommen und Prepped weiß, wen es benachrichtigt */
    externId: text("extern_id"),
    /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
    installation: text("installation").notNull().default("prepped"),
    erfasstVon: uuid("erfasst_von").references(() => konto.id, { onDelete: "set null" }),
    liveAm: zeit("live_am"),
    liveGemeldetAm: zeit("live_gemeldet_am"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [
    index("wunsch_status_idx").on(t.status, t.stimmen),
    uniqueIndex("wunsch_extern_idx").on(t.installation, t.externId).where(sql`${t.externId} is not null`),
  ],
);
