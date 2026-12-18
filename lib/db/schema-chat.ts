import { sql } from "drizzle-orm";
import { bigint, boolean, customType, index, pgTable, text, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 3: Chat (docs/ARCHITEKTUR.md, Bereich „Chat“). Kanäle und DMs sind beide `kanal` (art = kanal | dm).
 * Abweichung von der Architektur-Tabelle: `kanal_mitglied` hat `meldungen` (alle | erwaehnungen | stumm) statt
 * nur `stumm`, weil die Seite drei Stufen zeigt (docs/SEITEN.md). Dazu `anhang` für Dateien.
 */

/** Volltext-Spalte (Postgres tsvector); wird von der Datenbank selbst gefüllt */
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const kanal = pgTable(
  "kanal",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Name ohne #; bei DMs leer (der Titel ergibt sich aus den Mitgliedern) */
    name: text("name"),
    /** kanal | dm */
    art: text("art").notNull().default("kanal"),
    beschreibung: text("beschreibung").notNull().default(""),
    privat: boolean("privat").notNull().default(false),
    /** Archiviert = aus den Listen weg und nur noch lesbar */
    archiviert: boolean("archiviert").notNull().default(false),
    /** Schlüssel der Standard-Kanäle (general, announcements …, entwurf/BRIEF.md): So wird ein umbenannter Kanal nicht neu angelegt */
    standard: text("standard"),
    erstelltVon: uuid("erstellt_von").references(() => konto.id, { onDelete: "set null" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("kanal_name_eindeutig").on(sql`lower(${t.name})`).where(sql`${t.art} = 'kanal'`),
    uniqueIndex("kanal_standard_eindeutig").on(t.standard).where(sql`${t.standard} is not null`),
  ],
);

export const kanalMitglied = pgTable(
  "kanal_mitglied",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kanalId: uuid("kanal_id").notNull().references(() => kanal.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    /** Alles bis hierhin ist gelesen (für den Ungelesen-Zähler) */
    gelesenBis: zeit("gelesen_bis").notNull().defaultNow(),
    /** alle | erwaehnungen | stumm */
    meldungen: text("meldungen").notNull().default("erwaehnungen"),
    seit: zeit("seit").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("kanal_mitglied_eindeutig").on(t.kanalId, t.kontoId), index("kanal_mitglied_konto_idx").on(t.kontoId)],
);

export const nachricht = pgTable(
  "nachricht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kanalId: uuid("kanal_id").notNull().references(() => kanal.id, { onDelete: "cascade" }),
    autorId: uuid("autor_id").notNull().references(() => konto.id),
    text: text("text").notNull(),
    /** Thread: die Nachricht, auf die geantwortet wird */
    elternId: uuid("eltern_id").references((): AnyPgColumn => nachricht.id, { onDelete: "cascade" }),
    angeheftet: boolean("angeheftet").notNull().default(false),
    /** „Lösen“ am Thread */
    geloest: boolean("geloest").notNull().default(false),
    geloeschtAm: zeit("geloescht_am"),
    bearbeitetAm: zeit("bearbeitet_am"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    suchtext: tsvector("suchtext").generatedAlwaysAs(sql`to_tsvector('german', coalesce("text", ''))`),
  },
  (t) => [
    index("nachricht_kanal_zeit_idx").on(t.kanalId, t.erstelltAm),
    index("nachricht_eltern_idx").on(t.elternId),
    index("nachricht_suche_idx").using("gin", t.suchtext),
  ],
);

export const nachrichtReaktion = pgTable(
  "nachricht_reaktion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nachrichtId: uuid("nachricht_id").notNull().references(() => nachricht.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    zeichen: text("zeichen").notNull(),
  },
  (t) => [uniqueIndex("reaktion_eindeutig").on(t.nachrichtId, t.kontoId, t.zeichen)],
);

export const gespeichert = pgTable(
  "gespeichert",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    nachrichtId: uuid("nachricht_id").notNull().references(() => nachricht.id, { onDelete: "cascade" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("gespeichert_eindeutig").on(t.kontoId, t.nachrichtId)],
);

/** Dateien an Nachrichten. Das Volume `hq-dateien` hält die Datei unter einem zufälligen Namen, hier steht der echte. */
export const anhang = pgTable(
  "anhang",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** leer = hochgeladen, aber noch nicht gesendet (wird nach 24 Stunden weggeräumt) */
    nachrichtId: uuid("nachricht_id").references(() => nachricht.id, { onDelete: "cascade" }),
    kanalId: uuid("kanal_id").notNull().references(() => kanal.id, { onDelete: "cascade" }),
    hochgeladenVon: uuid("hochgeladen_von").notNull().references(() => konto.id),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    groesse: bigint("groesse", { mode: "number" }).notNull(),
    /** relativ zu HQ_DATEIEN, z. B. chat/2026/12/<zufall> */
    pfad: text("pfad").notNull(),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("anhang_nachricht_idx").on(t.nachrichtId)],
);
