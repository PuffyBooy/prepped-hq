import { boolean, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";
import { socialPost } from "./schema-social";

/**
 * Etappe 10: Releases und Wochenbericht (docs/ARCHITEKTUR.md, Bereiche „Releases“ und „Bericht“).
 *
 * Abweichungen von der Tabelle dort:
 * - `release_notiz` hat eine Zeile je Änderung (gemergter PR oder Tag) statt einer Notiz je Tag: `quelle_id` (`pr:174`, `tag:v1.2`,
 *   eindeutig, so wird nie etwas doppelt übernommen), `titel` (von GitHub), `github_text` (gekürzter PR-Text als Schreibhilfe),
 *   `text_md` ist der Changelog-Text, der veröffentlicht wird (Standard: der Titel), `bereich`, `oeffentlich`. `gepostet_in` ist
 *   aufgeteilt in `gepostet_chat_am/von`; `social_post_id` verweist auf den Entwurf im Social-Planer. `beispiel` markiert Seed-Daten.
 * - `wochenbericht`: `zahlen_json` hält die Summen und Listen (`BerichtDaten`), `inhalt_md` ist daraus mit der festen Vorlage
 *   gerendert; dazu `von`/`bis` (Wiener Tage), `titel`, `ausgeblendet_json` (abgewählte Abschnitte) und die Versand-Zeitpunkte.
 */

export const releaseNotiz = pgTable(
  "release_notiz",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** pr:<nummer> | tag:<name> | beispiel:<n> */
    quelleId: text("quelle_id").notNull(),
    /** pr | tag */
    art: text("art").notNull().default("pr"),
    nummer: integer("nummer"),
    titel: text("titel").notNull(),
    githubText: text("github_text").notNull().default(""),
    url: text("url"),
    gemergtAm: zeit("gemergt_am").notNull(),
    /** schueler | lehrkraefte | admin | technik */
    bereich: text("bereich").notNull().default("schueler"),
    /** der Changelog-Text (erscheint in #releases und auf prepped.at/neu) */
    textMd: text("text_md").notNull(),
    textBearbeitet: boolean("text_bearbeitet").notNull().default(false),
    oeffentlich: boolean("oeffentlich").notNull().default(false),
    gepostetChatAm: zeit("gepostet_chat_am"),
    gepostetChatVon: uuid("gepostet_chat_von").references(() => konto.id, { onDelete: "set null" }),
    socialPostId: uuid("social_post_id").references(() => socialPost.id, { onDelete: "set null" }),
    beispiel: boolean("beispiel").notNull().default(false),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("release_notiz_quelle_eindeutig").on(t.quelleId), index("release_notiz_datum_idx").on(t.gemergtAm)],
);

export const wochenbericht = pgTable(
  "wochenbericht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kw: integer("kw").notNull(),
    jahr: integer("jahr").notNull(),
    /** Wiener Tage, die der Bericht abdeckt (Montag bis Sonntag bzw. Freitag) */
    von: text("von").notNull(),
    bis: text("bis").notNull(),
    titel: text("titel").notNull(),
    /** entwurf | geprueft | gesendet */
    status: text("status").notNull().default("entwurf"),
    /** BerichtDaten als JSON: nur Summen und Titel aus dem Team, nie Namen von Schüler:innen */
    zahlenJson: text("zahlen_json").notNull(),
    inhaltMd: text("inhalt_md").notNull().default(""),
    kommentar: text("kommentar").notNull().default(""),
    /** abgewählte Abschnitte, z. B. ["social"] */
    ausgeblendetJson: text("ausgeblendet_json").notNull().default("[]"),
    geprueftVon: uuid("geprueft_von").references(() => konto.id, { onDelete: "set null" }),
    geprueftAm: zeit("geprueft_am"),
    mailAm: zeit("mail_am"),
    mailAnzahl: integer("mail_anzahl").notNull().default(0),
    chatAm: zeit("chat_am"),
    gesendetVon: uuid("gesendet_von").references(() => konto.id, { onDelete: "set null" }),
    beispiel: boolean("beispiel").notNull().default(false),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wochenbericht_woche_eindeutig").on(t.jahr, t.kw)],
);
