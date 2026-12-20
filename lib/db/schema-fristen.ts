import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 5: Fristen und Förderanträge (docs/ARCHITEKTUR.md, Bereich „Fristen“). Abweichungen von der Tabelle dort:
 * `foerderung` hat dazu `art` (Förderung, Wettbewerb, Credits), `zustaendig_id` (Verantwortlich, auch ohne Frist),
 * `ergebnis` (Freitext zur Zu- oder Absage) und `geaendert_am`; `frist.erinnern_tage` ist eine Zahlenliste (Standard 7 und 1).
 * Dazu `frist_erinnerung`: Merkzettel, welche Erinnerung für welches Datum schon verschickt wurde (damit der Worker
 * nie doppelt erinnert).
 */

export const frist = pgTable(
  "frist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** „Was ist fällig“, z. B. „Antwort auf Rückfragen“ */
    titel: text("titel").notNull(),
    /** Wiener Kalendertag, ohne Uhrzeit */
    datum: date("datum", { mode: "string" }).notNull(),
    /** antrag (gehört zu einem Antrag) | termin (eigenständige Frist) */
    art: text("art").notNull().default("termin"),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    /** Wie viele Tage vorher erinnert wird, z. B. {7,1} */
    erinnernTage: integer("erinnern_tage").array().notNull().default(sql`'{7,1}'::integer[]`),
    erledigt: boolean("erledigt").notNull().default(false),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [index("frist_datum_idx").on(t.datum), index("frist_zust_idx").on(t.zustId)],
);

/** Welche Erinnerung (Tage vorher) für welches Fristdatum wurde schon verschickt. Ändert sich das Datum, gilt es neu. */
export const fristErinnerung = pgTable(
  "frist_erinnerung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fristId: uuid("frist_id").notNull().references(() => frist.id, { onDelete: "cascade" }),
    tage: integer("tage").notNull(),
    fuerDatum: date("fuer_datum", { mode: "string" }).notNull(),
    gesendetAm: zeit("gesendet_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("frist_erinnerung_eindeutig").on(t.fristId, t.tage, t.fuerDatum)],
);

export type Unterlage = { t: string; ok: boolean };

export const foerderung = pgTable(
  "foerderung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Förderstelle bzw. Veranstalter, z. B. „aws“ */
    stelle: text("stelle").notNull().default(""),
    programm: text("programm").notNull(),
    /** foerderung | wettbewerb | credits */
    art: text("art").notNull().default("foerderung"),
    /** Freitext („bis ca. …“): Beträge und Programme sind vor der Einreichung zu prüfen */
    betrag: text("betrag").notNull().default(""),
    /** idee | in_arbeit | eingereicht | zusage | absage */
    status: text("status").notNull().default("idee"),
    zustaendigId: uuid("zustaendig_id").references(() => konto.id, { onDelete: "set null" }),
    /** nächste Frist dieses Antrags */
    fristId: uuid("frist_id").references(() => frist.id, { onDelete: "set null" }),
    unterlagenJson: jsonb("unterlagen_json").$type<Unterlage[]>().notNull().default([]),
    notizen: text("notizen").notNull().default(""),
    ergebnis: text("ergebnis").notNull().default(""),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [index("foerderung_status_idx").on(t.status), index("foerderung_zust_idx").on(t.zustaendigId), index("foerderung_frist_idx").on(t.fristId)],
);
