import { sql } from "drizzle-orm";
import { boolean, date, index, integer, pgTable, text, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { kanal } from "./schema-chat";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 4: Aufgaben (docs/ARCHITEKTUR.md, Bereich „Aufgaben“). Abweichungen von der Tabelle dort: `projekt` hat keine
 * Farbe (die Seite zeigt keine), `aufgabe` hat dazu `geaendert_von`, `geaendert_am` und `letzte_aenderung` für
 * „Neu für dich“ sowie `erledigt_am`, damit das Board nur kürzlich Erledigtes lädt.
 */

export const projekt = pgTable(
  "projekt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** aktiv | archiviert */
    status: text("status").notNull().default("aktiv"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("projekt_name_eindeutig").on(sql`lower(${t.name})`)],
);

export const aufgabe = pgTable(
  "aufgabe",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** PRE-100, PRE-101 … (fortlaufend; Lücken sind möglich, die Nummer wird nie neu vergeben) */
    nummer: integer("nummer").notNull().generatedAlwaysAsIdentity({ startWith: 100 }),
    titel: text("titel").notNull(),
    beschreibung: text("beschreibung").notNull().default(""),
    projektId: uuid("projekt_id").references(() => projekt.id, { onDelete: "set null" }),
    /** Kanal, aus dem die Aufgabe stammt oder zu dem sie gehört (Reiter „Aufgaben“ im Chat) */
    kanalId: uuid("kanal_id").references(() => kanal.id, { onDelete: "set null" }),
    zustaendigId: uuid("zustaendig_id").references(() => konto.id, { onDelete: "set null" }),
    /** hoch | mittel | niedrig */
    prio: text("prio").notNull().default("mittel"),
    /** eingang | geplant | in_arbeit | review | erledigt */
    status: text("status").notNull().default("eingang"),
    /** Fälligkeit als Datum (Wiener Kalendertag, ohne Uhrzeit) */
    frist: date("frist", { mode: "string" }),
    /** manuell | chat */
    quelle: text("quelle").notNull().default("manuell"),
    /** bei quelle = chat: die Nachricht */
    quelleId: uuid("quelle_id"),
    /** Unteraufgabe: die übergeordnete Aufgabe */
    elternId: uuid("eltern_id").references((): AnyPgColumn => aufgabe.id, { onDelete: "cascade" }),
    erstelltVon: uuid("erstellt_von").references(() => konto.id, { onDelete: "set null" }),
    geaendertVon: uuid("geaendert_von").references(() => konto.id, { onDelete: "set null" }),
    /** kurzer Satz zur letzten Änderung, z. B. „hat dir die Aufgabe zugewiesen“ (für „Neu für dich“) */
    letzteAenderung: text("letzte_aenderung").notNull().default(""),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
    erledigtAm: zeit("erledigt_am"),
  },
  (t) => [
    uniqueIndex("aufgabe_nummer_eindeutig").on(t.nummer),
    index("aufgabe_zustaendig_idx").on(t.zustaendigId),
    index("aufgabe_projekt_idx").on(t.projektId),
    index("aufgabe_kanal_idx").on(t.kanalId),
    index("aufgabe_eltern_idx").on(t.elternId),
    index("aufgabe_status_idx").on(t.status),
  ],
);

/** Kommentare und Verlauf einer Aufgabe (system = automatischer Eintrag wie „hat Status geändert“) */
export const aufgabeKommentar = pgTable(
  "aufgabe_kommentar",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    aufgabeId: uuid("aufgabe_id").notNull().references(() => aufgabe.id, { onDelete: "cascade" }),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    system: boolean("system").notNull().default(false),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("aufgabe_kommentar_idx").on(t.aufgabeId, t.erstelltAm)],
);

/** „Neu für dich“: Wann hat diese Person die Aufgabe zuletzt angesehen? */
export const aufgabeGesehen = pgTable(
  "aufgabe_gesehen",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    aufgabeId: uuid("aufgabe_id").notNull().references(() => aufgabe.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    gesehenAm: zeit("gesehen_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("aufgabe_gesehen_eindeutig").on(t.aufgabeId, t.kontoId)],
);
