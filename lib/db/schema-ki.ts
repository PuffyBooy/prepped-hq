import { boolean, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { konto, rolle, zeit } from "./schema-konto";
import { markeDatei } from "./schema-social";

/**
 * Etappe 11: KI verbinden (MCP) (docs/ARCHITEKTUR.md, Bereich „KI“).
 *
 * Abweichungen von der Tabelle dort:
 * - Der OAuth-Server ist selbst gebaut (nicht das MCP-Plugin von better-auth): Nur so sind Zugriffs- und Refresh-Tokens ausschließlich
 *   als Hash gespeichert und „Trennen“ wirkt sofort. Dafür gibt es `ki_client` (Dynamic Client Registration), `ki_code` (einmalige
 *   Autorisierungscodes, Hash) und `ki_token` (Zugriffs- und Refresh-Token, Hash).
 * - `ki_verbindung` hat zusätzlich `client_id` als Verweis auf den registrierten Client, `name` (so zeigt die Seite die Verbindung) und
 *   `getrennt_am`. Eine getrennte Verbindung bleibt als Zeile erhalten (Protokoll), ihre Tokens werden gelöscht.
 * - `ki_person` hält je Person „Zugang entzogen“ (Owner) und die eigenen Einschränkungen („Was meine KI darf“) als Liste `bereich:art`.
 * - `ki_aktion` hält JEDEN Aufruf (auch reines Lesen und Abgewiesenes). Entwürfe stehen mit `payload_json` und Status `offen`, bis ein
 *   Mensch bestätigt (dann wird erst wirklich etwas angelegt) oder ablehnt.
 * - Wer verbinden darf und welche KIs erlaubt sind, steht in `einstellung` (`ki_wer`, `ki_erlaubt`).
 */

/** Registrierter OAuth-Client einer KI (Dynamic Client Registration, RFC 7591). Öffentlicher Client ohne Geheimnis, Schutz durch PKCE. */
export const kiClient = pgTable("ki_client", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** die client_id, die die KI bekommt (zufällig) */
  clientId: text("client_id").notNull().unique(),
  name: text("name").notNull(),
  /** JSON-Liste der erlaubten Weiterleitungs-Adressen */
  redirectUrisJson: text("redirect_uris_json").notNull(),
  /** claude | chatgpt | andere (nach Name und Adresse geschätzt, nur zur Anzeige und für „erlaubte KIs“) */
  ki: text("ki").notNull().default("andere"),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

/** Eine verbundene KI einer Person (ein Client pro Person und Anmeldung) */
export const kiVerbindung = pgTable(
  "ki_verbindung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    ki: text("ki").notNull().default("andere"),
    name: text("name").notNull(),
    zuletzt: zeit("zuletzt"),
    /** Owner hat die Verbindung pausiert oder der Zugang ist entzogen: jede Anfrage wird abgewiesen */
    gesperrt: boolean("gesperrt").notNull().default(false),
    getrenntAm: zeit("getrennt_am"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("ki_verbindung_konto_idx").on(t.kontoId)],
);

/** Einmaliger Autorisierungscode (nur als Hash, 5 Minuten gültig, einmal einlösbar) */
export const kiCode = pgTable("ki_code", {
  id: uuid("id").primaryKey().defaultRandom(),
  codeHash: text("code_hash").notNull().unique(),
  clientId: text("client_id").notNull(),
  kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: text("code_challenge").notNull(),
  /** die Adresse des MCP-Servers, für den der Code gilt (RFC 8707) */
  ressource: text("ressource").notNull(),
  bis: zeit("bis").notNull(),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

/** Zugriffs- und Refresh-Token einer Verbindung (nur als Hash). Löschen = sofort ungültig. */
export const kiToken = pgTable(
  "ki_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    verbindungId: uuid("verbindung_id").notNull().references(() => kiVerbindung.id, { onDelete: "cascade" }),
    /** zugriff | refresh */
    art: text("art").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    bis: zeit("bis").notNull(),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("ki_token_verbindung_idx").on(t.verbindungId)],
);

/** Rechte je Rolle für KIs: entwurf | lesen | keins. Fehlt eine Zeile, gilt der Standard aus der Rolle (lib/ki/regeln.ts). */
export const kiRecht = pgTable(
  "ki_recht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rolleId: uuid("rolle_id").notNull().references(() => rolle.id, { onDelete: "cascade" }),
    bereich: text("bereich").notNull(),
    stufe: text("stufe").notNull(),
  },
  (t) => [uniqueIndex("ki_recht_eindeutig").on(t.rolleId, t.bereich)],
);

/** Einstellungen je Person: Zugang entzogen (Owner) und eigene Einschränkungen */
export const kiPerson = pgTable("ki_person", {
  kontoId: uuid("konto_id").primaryKey().references(() => konto.id, { onDelete: "cascade" }),
  entzogen: boolean("entzogen").notNull().default(false),
  /** abgewählte Fähigkeiten als JSON-Liste „bereich:lesen“ oder „bereich:entwurf“ */
  ausJson: text("aus_json").notNull().default("[]"),
});

/** Jeder Aufruf einer KI. Entwürfe bleiben `offen`, bis ein Mensch bestätigt oder ablehnt. */
export const kiAktion = pgTable(
  "ki_aktion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    verbindungId: uuid("verbindung_id").references(() => kiVerbindung.id, { onDelete: "set null" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    ki: text("ki").notNull().default("andere"),
    werkzeug: text("werkzeug").notNull(),
    bereich: text("bereich").notNull(),
    /** lesen | entwurf */
    art: text("art").notNull(),
    /** Was die KI getan hat, ein Satz auf Deutsch (nie mit Inhalten aus Mails oder Chats) */
    was: text("was").notNull(),
    ziel: text("ziel").notNull().default(""),
    /** gelesen | offen | bestaetigt | abgelehnt | abgewiesen | fehler */
    status: text("status").notNull(),
    brauchtBestaetigung: boolean("braucht_bestaetigung").notNull().default(false),
    /** Inhalt des Entwurfs (Aufgabe, Post, Antwort), bis er bestätigt oder abgelehnt ist */
    payloadJson: text("payload_json"),
    bestaetigtVon: uuid("bestaetigt_von").references(() => konto.id, { onDelete: "set null" }),
    entschiedenAm: zeit("entschieden_am"),
    /** was nach dem Bestätigen entstanden ist, z. B. „PRE-151“ */
    ergebnis: text("ergebnis"),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("ki_aktion_konto_idx").on(t.kontoId, t.erstelltAm), index("ki_aktion_status_idx").on(t.status)],
);

/**
 * Einmalige Hochlade-Links der KI für die Videodatenbank (Werkzeug `video_hochladelink`). Nur der Hash des Tokens liegt hier. Der Link gilt
 * kurz (`bis`) und genau einmal (`benutzt_am`). Das Video landet wie jeder Upload im Marken-Ordner und wartet auf die Freigabe.
 */
export const kiUpload = pgTable("ki_upload", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  motiv: text("motiv").notNull(),
  thema: text("thema").notNull().default(""),
  stil: text("stil").notNull().default(""),
  stimme: text("stimme").notNull().default(""),
  skript: text("skript").notNull().default(""),
  bis: zeit("bis").notNull(),
  benutztAm: zeit("benutzt_am"),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

/**
 * Abhol-Links für Videos (Werkzeug `video_abholen`): Gegenstück zu `ki_upload`. Der Link gilt für genau EIN Video und mehrfach (Buffer holt die
 * Datei oft zweimal: erst Kopf, dann Inhalt), aber nur kurz (`bis`); die Rechte der Person werden bei jedem Abruf neu geprüft. Nur der Hash des Tokens liegt hier.
 */
export const kiDownload = pgTable("ki_download", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  dateiId: uuid("datei_id").notNull().references(() => markeDatei.id, { onDelete: "cascade" }),
  bis: zeit("bis").notNull(),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});
