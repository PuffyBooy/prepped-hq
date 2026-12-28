import { sql } from "drizzle-orm";
import { bigint, boolean, customType, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { aufgabe } from "./schema-aufgaben";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 9: Social Media, Marken-Ordner, Wissen (docs/ARCHITEKTUR.md, Bereiche „Social“, „Marke“, „Wissen“).
 *
 * Abweichungen von der Tabelle dort:
 * - `social_post` hat dazu `nummer` (SM-…, fortlaufend), `hashtags`, `format`, `freigabe_pruefsumme` (Fingerabdruck dessen, was
 *   Alex freigegeben hat: Ändert sich danach etwas, gilt die Freigabe nicht mehr), `aenderung_text` (Wunsch „Änderung anfordern“).
 *   `grafik_von` ist die Person mit dem Grafik-Auftrag (Sarah, extern).
 * - `social_kanal_post.kennzahlen_json` hält nur SUMMEN (Reichweite, Saves, Shares, Klicks, Registrierungen), nie Daten einzelner Personen.
 * - `social_idee` hat die Stimmen in einer eigenen Tabelle (`social_idee_stimme`, eine Stimme je Person), `stimmen` ist daraus gezählt.
 * - `social_kommentar`, `social_datei` (Grafiken zum Post), `marke_vorlage` (Links zu Canva/Figma) und `wissen_favorit` sind neu.
 * - `marken_datei` heißt hier `marke_datei` (wie die anderen Tabellen) und hat `motiv`, `kanal`, `art` (foto | video), `freigabe`.
 * - `wissen_seite.pfad` ist ein URL-tauglicher Kurzname (eindeutig); `wissen_version` hat dazu `nr` und `titel`.
 */

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const socialPost = pgTable(
  "social_post",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nummer: integer("nummer").notNull().generatedAlwaysAsIdentity({ startWith: 200 }),
    titel: text("titel").notNull(),
    /** Caption / Text des Posts */
    text: text("text").notNull().default(""),
    hashtags: text("hashtags").notNull().default(""),
    /** reel | story | karussell | post | short */
    format: text("format").notNull().default("reel"),
    /** entwurf | zur_freigabe | freigegeben | geplant | veroeffentlicht */
    status: text("status").notNull().default("entwurf"),
    zustId: uuid("zust_id").references(() => konto.id, { onDelete: "set null" }),
    /** Person mit Grafik-Auftrag (extern, z. B. Sarah) */
    grafikVon: uuid("grafik_von").references(() => konto.id, { onDelete: "set null" }),
    freigabeVon: uuid("freigabe_von").references(() => konto.id, { onDelete: "set null" }),
    freigabeAm: zeit("freigabe_am"),
    /** sha256 aus Titel, Text, Hashtags, Zeit und Kanälen zum Zeitpunkt der Freigabe */
    freigabePruefsumme: text("freigabe_pruefsumme"),
    geplantFuer: zeit("geplant_fuer"),
    /** Was Alex bei „Änderung anfordern“ geschrieben hat (bis der Post wieder zur Freigabe geht) */
    aenderungText: text("aenderung_text"),
    aufgabeId: uuid("aufgabe_id").references(() => aufgabe.id, { onDelete: "set null" }),
    erstelltVon: uuid("erstellt_von").references(() => konto.id, { onDelete: "set null" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("social_post_nummer_eindeutig").on(t.nummer),
    index("social_post_status_idx").on(t.status, t.geplantFuer),
    index("social_post_grafik_idx").on(t.grafikVon),
  ],
);

/**
 * Der verbundene YouTube-Kanal (genau einer, der Kanal von Prepped). Der Owner verbindet ihn per Google-Anmeldung, Token verschlüsselt
 * (lib/verschluesselung.ts). Nur ein Datensatz: `einzig` ist immer true und eindeutig.
 */
export const youtubeVerbindung = pgTable("youtube_verbindung", {
  id: uuid("id").primaryKey().defaultRandom(),
  einzig: boolean("einzig").notNull().default(true).unique(),
  verbundenVon: uuid("verbunden_von").references(() => konto.id, { onDelete: "set null" }),
  kanalId: text("kanal_id").notNull().default(""),
  kanalName: text("kanal_name").notNull().default(""),
  /** verschlüsseltes JSON: { refresh, zugriff, laeuftAb } */
  tokenEnc: text("token_enc").notNull(),
  /** letzter Fehler in Klartext für die Anzeige (zum Beispiel „Zugang abgelaufen“), sonst null */
  fehler: text("fehler"),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

export const socialKanalPost = pgTable(
  "social_kanal_post",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => socialPost.id, { onDelete: "cascade" }),
    /** instagram | tiktok | linkedin | youtube */
    kanal: text("kanal").notNull(),
    /** ID des Beitrags in Buffer, oder `yt:<Video-ID>` bei YouTube direkt (erst nach Freigabe und Übergabe) */
    bufferId: text("buffer_id"),
    /** offen | geplant | veroeffentlicht | fehler */
    status: text("status").notNull().default("offen"),
    fehler: text("fehler"),
    /** nur Summen: { reichweite, saves, shares, klicks, registrierungen } */
    kennzahlenJson: text("kennzahlen_json"),
    veroeffentlichtAm: zeit("veroeffentlicht_am"),
  },
  (t) => [uniqueIndex("social_kanal_post_eindeutig").on(t.postId, t.kanal)],
);

/**
 * Zahlen zu veröffentlichten Posts, wie Buffer sie meldet (auch Posts, die direkt in Buffer geplant wurden und im HQ nicht vorkommen).
 * `zahlen_json` hält nur Summen je Post (aufrufe, likes, kommentare, reichweite, shares, saves). Gefüllt vom Worker „social-zahlen“.
 */
export const socialBufferPost = pgTable(
  "social_buffer_post",
  {
    bufferId: text("buffer_id").primaryKey(),
    kanal: text("kanal").notNull(),
    text: text("text").notNull().default(""),
    gesendetAm: zeit("gesendet_am").notNull(),
    zahlenJson: text("zahlen_json"),
    /** Stand der Zahlen laut Buffer (Buffer aktualisiert etwa täglich) */
    zahlenStand: zeit("zahlen_stand"),
    abgeglichenAm: zeit("abgeglichen_am").notNull().defaultNow(),
  },
  (t) => [index("social_buffer_post_gesendet").on(t.gesendetAm)],
);

export const socialIdee = pgTable(
  "social_idee",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titel: text("titel").notNull(),
    quelle: text("quelle").notNull().default(""),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    stimmen: integer("stimmen").notNull().default(0),
    /** offen | umgewandelt */
    status: text("status").notNull().default("offen"),
    postId: uuid("post_id").references(() => socialPost.id, { onDelete: "set null" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("social_idee_status_idx").on(t.status, t.stimmen)],
);

export const socialIdeeStimme = pgTable(
  "social_idee_stimme",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ideeId: uuid("idee_id").notNull().references(() => socialIdee.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("social_idee_stimme_eindeutig").on(t.ideeId, t.kontoId)],
);

export const socialKommentar = pgTable(
  "social_kommentar",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => socialPost.id, { onDelete: "cascade" }),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    /** automatischer Eintrag (Freigabe, Änderungswunsch …) */
    system: boolean("system").notNull().default(false),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [index("social_kommentar_post_idx").on(t.postId, t.zeit)],
);

/** Grafiken und Videos zu einem Post (die Datei liegt im Volume `hq-dateien` unter `social/…`) */
export const socialDatei = pgTable(
  "social_datei",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => socialPost.id, { onDelete: "cascade" }),
    hochgeladenVon: uuid("hochgeladen_von").references(() => konto.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    groesse: bigint("groesse", { mode: "number" }).notNull(),
    pfad: text("pfad").notNull(),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("social_datei_post_idx").on(t.postId)],
);

/** Marken-Ordner: Fotos und Videos mit Lizenz und Freigabe (die Datei liegt unter `marke/…`) */
export const markeDatei = pgTable(
  "marke_datei",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    motiv: text("motiv").notNull(),
    name: text("name").notNull(),
    /** foto | video */
    art: text("art").notNull().default("foto"),
    /** instagram | tiktok | linkedin | youtube | schulen */
    kanal: text("kanal").notNull().default("instagram"),
    /** eigen | frei_cc | nur_intern */
    lizenz: text("lizenz").notNull().default("eigen"),
    /** wartet | freigegeben */
    freigabe: text("freigabe").notNull().default("wartet"),
    freigegebenVon: uuid("freigegeben_von").references(() => konto.id, { onDelete: "set null" }),
    mime: text("mime").notNull(),
    groesse: bigint("groesse", { mode: "number" }).notNull(),
    pfad: text("pfad").notNull(),
    hochgeladenVon: uuid("hochgeladen_von").references(() => konto.id, { onDelete: "set null" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    /** Videodatenbank (nur bei Videos): Stil, Thema, Stimme, Skript und Stand */
    stil: text("stil").notNull().default(""),
    thema: text("thema").notNull().default(""),
    stimme: text("stimme").notNull().default(""),
    skript: text("skript").notNull().default(""),
    /** bereit | verwendet | archiv */
    videoStatus: text("video_status").notNull().default("bereit"),
    verwendetAm: zeit("verwendet_am"),
    /** Wann der Worker die Videodatei gelöscht hat (gepostet + Frist); die Angaben bleiben */
    dateiGeloeschtAm: zeit("datei_geloescht_am"),
  },
  (t) => [index("marke_datei_freigabe_idx").on(t.freigabe)],
);

/** Marken-Ordner: Vorlagen als Links zu Canva oder Figma */
export const markeVorlage = pgTable("marke_vorlage", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** z. B. „1080 × 1920 px · 9:16“ */
  format: text("format").notNull().default(""),
  /** Nutzungshinweis */
  hinweis: text("hinweis").notNull().default(""),
  /** https-Link zur Vorlage (Canva, Figma …) */
  link: text("link").notNull(),
  /** Post-Format, mit dem „Als Post starten“ beginnt */
  postFormat: text("post_format").notNull().default("reel"),
  reihenfolge: integer("reihenfolge").notNull().default(0),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

export const wissenSeite = pgTable(
  "wissen_seite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titel: text("titel").notNull(),
    /** URL-tauglicher Kurzname aus dem Titel, eindeutig */
    pfad: text("pfad").notNull(),
    /** firma | produkt | technik | marketing | support | team | besprechungen | berichte */
    bereich: text("bereich").notNull().default("firma"),
    /** alle | owner_admin | extern */
    sichtbarFuer: text("sichtbar_fuer").notNull().default("alle"),
    inhaltMd: text("inhalt_md").notNull().default(""),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    geaendertVon: uuid("geaendert_von").references(() => konto.id, { onDelete: "set null" }),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
    suchtext: tsvector("suchtext").generatedAlwaysAs(sql`to_tsvector('german', coalesce("titel", '') || ' ' || coalesce("inhalt_md", ''))`),
  },
  (t) => [
    uniqueIndex("wissen_seite_pfad_eindeutig").on(t.pfad),
    index("wissen_seite_bereich_idx").on(t.bereich),
    index("wissen_seite_suche_idx").using("gin", t.suchtext),
  ],
);

export const wissenVersion = pgTable(
  "wissen_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seiteId: uuid("seite_id").notNull().references(() => wissenSeite.id, { onDelete: "cascade" }),
    nr: integer("nr").notNull(),
    titel: text("titel").notNull(),
    inhaltMd: text("inhalt_md").notNull(),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    /** Notiz, z. B. „Zurückgesetzt auf Fassung 2“ */
    hinweis: text("hinweis").notNull().default(""),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wissen_version_eindeutig").on(t.seiteId, t.nr)],
);

export const wissenKommentar = pgTable(
  "wissen_kommentar",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seiteId: uuid("seite_id").notNull().references(() => wissenSeite.id, { onDelete: "cascade" }),
    autorId: uuid("autor_id").references(() => konto.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [index("wissen_kommentar_seite_idx").on(t.seiteId, t.zeit)],
);

export const wissenFavorit = pgTable(
  "wissen_favorit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seiteId: uuid("seite_id").notNull().references(() => wissenSeite.id, { onDelete: "cascade" }),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("wissen_favorit_eindeutig").on(t.seiteId, t.kontoId)],
);
