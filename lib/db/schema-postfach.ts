import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 7: Postfach und Mail (docs/MAIL.md, docs/ARCHITEKTUR.md, Bereich „Postfach“). Abweichungen von der Tabelle dort:
 * - `signatur_html` steht nicht in `postfach_adresse`, sondern in der eigenen Tabelle `postfach_signatur` (groß und kompakt,
 *   dazu die Angaben, aus denen sie entstanden ist, damit „Signatur neu erzeugen“ möglich ist).
 * - `postfach_adresse` hat dazu `status`, `fehler`, `jmap_stand` (wie weit der Worker schon gelesen hat) und `speicher_mb`.
 * - `postfach_gespraech` hat dazu `extern_id` (macht den Import aus Prepped doppelt-sicher), `von_name`, `von_adresse`,
 *   `letzter_eingang_am` (Wartezeit) und `verknuepft_json` (Aufgaben, die aus dem Gespräch entstanden sind).
 * - Interne Notizen sind Nachrichten mit `intern = true` (kein Mail-Versand), es gibt keine eigene Notiz-Tabelle.
 * - `postfach_einrichtung`: Einmal-Links, mit denen die Person ihr Mail-Passwort selbst setzt (nur der Hash des Tokens liegt hier).
 * Von Mails liegt der Text in der HQ-Datenbank (nötig zum Antworten). Erledigte Gespräche werden nach 24 Monaten gelöscht.
 */

export const postfachAdresse = pgTable(
  "postfach_adresse",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** volle Adresse, klein geschrieben, z. B. support@prepped.at */
    adresse: text("adresse").notNull().unique(),
    /** persoenlich | team | alias */
    art: text("art").notNull().default("team"),
    /** Id des Kontos in Stalwart (JMAP-accountId); bei Aliasen leer */
    stalwartId: text("stalwart_id"),
    /** Id des Absenders bei Brevo */
    brevoAbsender: text("brevo_absender"),
    /** bei Alias: Ziel-Adresse; sonst optionale Kopie */
    weiterleitung: text("weiterleitung"),
    /** aktiv | einladung (Einrichtung noch offen) | deaktiviert | fehler */
    status: text("status").notNull().default("aktiv"),
    fehler: text("fehler"),
    jmapStand: text("jmap_stand"),
    zuletztAbgeholtAm: zeit("zuletzt_abgeholt_am"),
    speicherMb: integer("speicher_mb"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
);

export const postfachZugriff = pgTable(
  "postfach_zugriff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adresseId: uuid("adresse_id").notNull().references(() => postfachAdresse.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("postfach_zugriff_eindeutig").on(t.adresseId, t.kontoId)],
);

export type Verknuepfung = { art: "aufgabe" | "bug" | "idee"; id: string; nummer: number };

export const postfachGespraech = pgTable(
  "postfach_gespraech",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** mail | prepped_feedback | prepped_fehler | prepped_wunsch */
    quelle: text("quelle").notNull().default("mail"),
    adresseId: uuid("adresse_id").references(() => postfachAdresse.id, { onDelete: "set null" }),
    /** Id des Eintrags in Prepped (nur Quelle prepped): so wird nichts doppelt übernommen */
    externId: text("extern_id"),
    betreff: text("betreff").notNull().default("(ohne Betreff)"),
    /** datenschutz | konto | schulzugang | presse | bug | feature | rechnung | foerderung | feedback | spam | sonstiges */
    kategorie: text("kategorie").notNull().default("sonstiges"),
    /** hoch | mittel | niedrig */
    prio: text("prio").notNull().default("mittel"),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    /** offen | wartet | erledigt */
    status: text("status").notNull().default("offen"),
    vonName: text("von_name").notNull().default(""),
    vonAdresse: text("von_adresse").notNull().default(""),
    /** nur eine ID als Verweis, keine Kopie von Personendaten (docs/ARCHITEKTUR.md) */
    preppedKontoRef: text("prepped_konto_ref"),
    verknuepftJson: jsonb("verknuepft_json").$type<Verknuepfung[]>().notNull().default([]),
    /** letzte eingehende Nachricht: daraus ergibt sich die Wartezeit */
    letzterEingangAm: zeit("letzter_eingang_am").notNull().defaultNow(),
    erledigtAm: zeit("erledigt_am"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [
    index("postfach_gespraech_status_idx").on(t.status, t.letzterEingangAm),
    index("postfach_gespraech_adresse_idx").on(t.adresseId),
    index("postfach_gespraech_zust_idx").on(t.zustId),
    uniqueIndex("postfach_gespraech_extern_idx").on(t.quelle, t.externId).where(sql`${t.externId} is not null`),
  ],
);

export const postfachNachricht = pgTable(
  "postfach_nachricht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gespraechId: uuid("gespraech_id").notNull().references(() => postfachGespraech.id, { onDelete: "cascade" }),
    /** ein (eingegangen) | aus (gesendet) | intern (Notiz, nie nach außen) */
    richtung: text("richtung").notNull(),
    messageId: text("message_id"),
    inReplyTo: text("in_reply_to"),
    jmapId: text("jmap_id"),
    adresseId: uuid("adresse_id").references(() => postfachAdresse.id, { onDelete: "set null" }),
    von: text("von").notNull().default(""),
    an: text("an").notNull().default(""),
    text: text("text").notNull().default(""),
    html: text("html"),
    intern: boolean("intern").notNull().default(false),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [
    index("postfach_nachricht_gespraech_idx").on(t.gespraechId, t.zeit),
    index("postfach_nachricht_msgid_idx").on(t.messageId),
    uniqueIndex("postfach_nachricht_eindeutig").on(t.adresseId, t.messageId).where(sql`${t.messageId} is not null and ${t.adresseId} is not null`),
  ],
);

export const antwortVorlage = pgTable("antwort_vorlage", {
  id: uuid("id").primaryKey().defaultRandom(),
  titel: text("titel").notNull().unique(),
  text: text("text").notNull(),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

export const postfachSignatur = pgTable("postfach_signatur", {
  id: uuid("id").primaryKey().defaultRandom(),
  adresseId: uuid("adresse_id").notNull().unique().references(() => postfachAdresse.id, { onDelete: "cascade" }),
  /** persoenlich (A1 groß, C2 kompakt) | team (H1 groß, H2 kompakt) */
  vorlage: text("vorlage").notNull(),
  name: text("name").notNull(),
  rolle: text("rolle").notNull().default(""),
  telefon: text("telefon").notNull().default(""),
  grossHtml: text("gross_html").notNull(),
  kompaktHtml: text("kompakt_html").notNull(),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

export const postfachEinrichtung = pgTable("postfach_einrichtung", {
  id: uuid("id").primaryKey().defaultRandom(),
  adresseId: uuid("adresse_id").notNull().references(() => postfachAdresse.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  bis: zeit("bis").notNull(),
  benutztAm: zeit("benutzt_am"),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});
