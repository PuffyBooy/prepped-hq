import { boolean, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 5: Kalender (docs/ARCHITEKTUR.md, Bereich „Kalender“). Abweichungen von der Tabelle dort:
 * - `termin` hat `quelle` (hq | google), `ganztag`, `erinnerung_min`, `ersteller_id` (statt `konto_id`: bei Google-Terminen
 *   ist es die Person, deren Kalender es ist) und die Merker für den Abgleich (`google_gesendet_am`, `google_etag`).
 *   Die Teilnehmer stehen in `termin_teilnehmer` (statt einer Liste in der Zeile).
 * - `termin_erinnerung`: Merkzettel, welche Erinnerung für welches Vorkommen schon verschickt wurde.
 * - `google_loeschung`: Merkzettel für Termine, die im HQ gelöscht wurden und noch in Google gelöscht werden müssen.
 * Start und Ende sind echte Zeitpunkte (timestamptz). Ganztägige Termine: Start = Mitternacht (Wiener Zeit) des ersten Tages,
 * Ende = Mitternacht nach dem letzten Tag.
 */

export const termin = pgTable(
  "termin",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** hq = im HQ angelegt (das HQ bestimmt) | google = aus Google gespiegelt (Google bestimmt) */
    quelle: text("quelle").notNull().default("hq"),
    titel: text("titel").notNull(),
    start: zeit("start").notNull(),
    ende: zeit("ende").notNull(),
    ganztag: boolean("ganztag").notNull().default(false),
    /** team | meine | deadline | release | social | marketing | abwesenheit | google */
    ebene: text("ebene").notNull().default("team"),
    /** keine | woche | monat */
    wiederholung: text("wiederholung").notNull().default("keine"),
    /** Minuten vorher (0 = keine Erinnerung) */
    erinnerungMin: integer("erinnerung_min").notNull().default(0),
    /** Beschreibung und Meeting-Notizen */
    notiz: text("notiz").notNull().default(""),
    erstellerId: uuid("ersteller_id").references(() => konto.id, { onDelete: "set null" }),
    /** Google: Id des Ereignisses in Google Kalender */
    googleId: text("google_id"),
    googleEtag: text("google_etag"),
    /** HQ-Termin: wann der Stand zuletzt nach Google geschrieben wurde (null = noch nie, älter als `geaendert_am` = ändern) */
    googleGesendetAm: zeit("google_gesendet_am"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [
    index("termin_start_idx").on(t.start),
    index("termin_ersteller_idx").on(t.erstellerId),
    uniqueIndex("termin_google_eindeutig").on(t.erstellerId, t.googleId),
  ],
);

export const terminTeilnehmer = pgTable(
  "termin_teilnehmer",
  {
    terminId: uuid("termin_id").notNull().references(() => termin.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.terminId, t.kontoId] }), index("termin_teilnehmer_konto_idx").on(t.kontoId)],
);

/** Welche Erinnerung (für welches Vorkommen eines Termins) schon verschickt wurde */
export const terminErinnerung = pgTable(
  "termin_erinnerung",
  {
    terminId: uuid("termin_id").notNull().references(() => termin.id, { onDelete: "cascade" }),
    vorkommenStart: timestamp("vorkommen_start", { withTimezone: true, mode: "date" }).notNull(),
    gesendetAm: zeit("gesendet_am").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.terminId, t.vorkommenStart] })],
);

/** OAuth-Zugang je Person; Token verschlüsselt (lib/verschluesselung.ts), nie im Klartext */
export const googleVerbindung = pgTable("google_verbindung", {
  id: uuid("id").primaryKey().defaultRandom(),
  kontoId: uuid("konto_id").notNull().unique().references(() => konto.id, { onDelete: "cascade" }),
  /** „primary“ = der Hauptkalender der Person */
  kalenderId: text("kalender_id").notNull().default("primary"),
  /** Google-Adresse, nur zur Anzeige („verbunden mit …“) */
  googleMail: text("google_mail").notNull().default(""),
  /** verschlüsseltes JSON: { refresh, zugriff, laeuftAb } */
  tokenEnc: text("token_enc").notNull(),
  /** Sync-Token von Google für „nur Änderungen seit dem letzten Mal“ */
  syncStand: text("sync_stand"),
  letzterSync: zeit("letzter_sync"),
  /** letzter Fehler in Klartext für die Anzeige (z. B. „Zugang abgelaufen, bitte neu verbinden“), sonst null */
  fehler: text("fehler"),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

export const googleLoeschung = pgTable("google_loeschung", {
  id: uuid("id").primaryKey().defaultRandom(),
  kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  googleId: text("google_id").notNull(),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});
