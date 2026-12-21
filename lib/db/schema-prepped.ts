import { boolean, date, doublePrecision, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 6: Anbindung an Prepped. Das HQ speichert hier NUR, was ihm selbst gehört (docs/ARCHITEKTUR.md, „Lese-Schnittstelle“):
 * - `kennzahl_speicher`: Zwischenspeicher der Summen aus Prepped (nie Personendaten), damit Seiten schnell sind und bei einer
 *   Störung den letzten Stand mit Zeit zeigen können. `beispiel` markiert Demodaten aus dem Seed (Seiten zeigen „Beispieldaten“).
 * - `zahlen_grenze`: Alarmgrenzen (KI-Wochenbudget, Warnschwelle, Tageslimit je Funktion).
 * - `prepped_alarm`: Merkzettel, welcher Alarm für welchen Zeitraum schon gemeldet wurde (damit der Worker nie doppelt meldet).
 * - `notfall_einsicht`: jede Notfall-Einsicht (nur Owner, Pflicht-Grund, befristet). Nur ID-Verweis auf das Prepped-Konto.
 * - `dsgvo_frist`: Eingang und 30-Tage-Frist je Datenschutz-Anfrage (nur Verweis und Daten, kein Inhalt, keine Namen).
 */

export const kennzahlSpeicher = pgTable("kennzahl_speicher", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** z. B. „kennzahlen:30“, „ki-kosten“, „server“, „sentry“, „posthog“ */
  schluessel: text("schluessel").notNull().unique(),
  wertJson: text("wert_json").notNull(),
  /** Stand laut Quelle */
  stand: zeit("stand").notNull(),
  geholtAm: zeit("geholt_am").notNull().defaultNow(),
  beispiel: boolean("beispiel").notNull().default(false),
});

export const zahlenGrenze = pgTable("zahlen_grenze", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** ki_wochenbudget (Euro), ki_warnschwelle (Prozent), ki_tageslimit:<funktion> (Euro) */
  schluessel: text("schluessel").notNull().unique(),
  wert: doublePrecision("wert").notNull(),
  geaendertVon: uuid("geaendert_von").references(() => konto.id, { onDelete: "set null" }),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

export const preppedAlarm = pgTable(
  "prepped_alarm",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** z. B. „ki-woche“, „ki-tag:erklaerung“, „dsgvo-bald:<anfrage>“ */
    schluessel: text("schluessel").notNull(),
    /** Wiener Tag (oder Datum der Frist), für den gemeldet wurde */
    zeitraum: text("zeitraum").notNull(),
    /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
    installation: text("installation").notNull().default("prepped"),
    gesendetAm: zeit("gesendet_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("prepped_alarm_eindeutig").on(t.installation, t.schluessel, t.zeitraum)],
);

export const notfallEinsicht = pgTable(
  "notfall_einsicht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    preppedKontoRef: text("prepped_konto_ref").notNull(),
    /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
    installation: text("installation").notNull().default("prepped"),
    /** nur die öffentliche Nummer (#2481), zur Anzeige im Protokoll */
    kontoNummer: text("konto_nummer").notNull().default(""),
    grund: text("grund").notNull(),
    vonId: uuid("von_id").references(() => konto.id, { onDelete: "set null" }),
    vonName: text("von_name").notNull(),
    gestartetAm: zeit("gestartet_am").notNull().defaultNow(),
    bis: zeit("bis").notNull(),
    beendetAm: zeit("beendet_am"),
    preppedEinsichtId: text("prepped_einsicht_id"),
    adminPfad: text("admin_pfad"),
  },
  (t) => [index("notfall_einsicht_konto_idx").on(t.installation, t.preppedKontoRef), index("notfall_einsicht_zeit_idx").on(t.gestartetAm)],
);

export const dsgvoFrist = pgTable("dsgvo_frist", {
  id: uuid("id").primaryKey().defaultRandom(),
  anfrageRef: text("anfrage_ref").notNull(),
  /** Etappe 15: aus welcher Prepped-Installation (Kennung, Standard „prepped“) */
  installation: text("installation").notNull().default("prepped"),

  art: text("art").notNull(),
  eingangAm: zeit("eingang_am").notNull(),
  /** Wiener Kalendertag: Eingang + 30 Tage */
  fristAm: date("frist_am", { mode: "string" }).notNull(),
  erledigtAm: zeit("erledigt_am"),
  aktualisiertAm: zeit("aktualisiert_am").notNull().defaultNow(),
}, (t) => [uniqueIndex("dsgvo_frist_eindeutig").on(t.installation, t.anfrageRef)]);
