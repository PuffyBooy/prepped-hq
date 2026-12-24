import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { anmeldeweg, bestaetigung, bremse, konto, passkey, rolle, teamSitzung, zeit, zweiterFaktor } from "./schema-konto";

/**
 * Etappe 1, Teil 2: Einladungen, Zugänge, Protokoll. Dazu die Zuordnung für den Drizzle-Adapter von better-auth.
 * Rollen, Konten und die better-auth-Tabellen stehen in schema-konto.ts.
 */
export * from "./schema-konto";

/** Offene Einladungen: Link 7 Tage gültig, Token nur als Hash gespeichert */
export const einladung = pgTable("einladung", {
  id: uuid("id").primaryKey().defaultRandom(),
  mail: text("mail").notNull(),
  rolleId: uuid("rolle_id").notNull().references(() => rolle.id),
  /** schränkt die Rolle ein (leer = alles, was die Rolle darf) */
  bereiche: text("bereiche").array(),
  /** Zugriff bis (für Externe Pflicht), wird zum Ablaufdatum des Kontos */
  bis: zeit("bis"),
  /** Wunsch: beim Annehmen gleich eine Adresse @prepped.at anlegen (nur der lokale Teil, z. B. „mia“) */
  postfachLokal: text("postfach_lokal"),
  /** Wunsch: beim Annehmen gleich einrichten (GitHub-Einladung, Start-Aufgabe), siehe lib/team/einrichtung.ts */
  einrichtung: jsonb("einrichtung").$type<{ github?: string; repo?: string; vorlage?: string }>(),
  tokenHash: text("token_hash").notNull().unique(),
  /** bis wann der Link gilt */
  gueltigBis: zeit("gueltig_bis").notNull(),
  /** wann die Mail rausging (leer = nur Link, z. B. weil Brevo nicht verbunden ist) */
  gesendet: zeit("gesendet"),
  angenommenAm: zeit("angenommen_am"),
  eingeladenVon: uuid("eingeladen_von").references(() => konto.id, { onDelete: "set null" }),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

/**
 * Start-Aufgaben für neue Personen (Einrichtung): Titel und Text mit {{name}} und {{repo}}. Eine Zeile hier ersetzt die eingebaute Vorlage
 * mit demselben Schlüssel; neue Schlüssel sind eigene Vorlagen. Änderbar im HQ-Connector, ohne Code und ohne PR.
 */
export const einrichtungVorlage = pgTable("einrichtung_vorlage", {
  schluessel: text("schluessel").primaryKey(),
  name: text("name").notNull(),
  titel: text("titel").notNull(),
  beschreibung: text("beschreibung").notNull(),
  geaendertVon: uuid("geaendert_von").references(() => konto.id, { onDelete: "set null" }),
  geaendertAm: zeit("geaendert_am").notNull().defaultNow(),
});

/** Wer hat Zugang zu welchem Dienst (Liste ohne Passwörter; Passwörter gehören in den Passwort-Manager) */
export const zugang = pgTable("zugang", {
  id: uuid("id").primaryKey().defaultRandom(),
  dienst: text("dienst").notNull(),
  beschreibung: text("beschreibung"),
  kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  besitzerId: uuid("besitzer_id").references(() => konto.id, { onDelete: "set null" }),
  /** Admin | Bearbeiten | Lesen */
  rolleDort: text("rolle_dort").notNull(),
  seit: zeit("seit").notNull().defaultNow(),
  bis: zeit("bis"),
  /** wo man ihn entzieht, z. B. „Buffer › Team › Mitglied entfernen“ */
  verwaltetIn: text("verwaltet_in"),
  geprueftAm: zeit("geprueft_am"),
});

/** Alle Admin-Aktionen, 1 Jahr aufbewahrt (docs/ARCHITEKTUR.md) */
export const protokoll = pgTable(
  "protokoll",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** leer = das System selbst (z. B. Worker) */
    wer: uuid("wer").references(() => konto.id, { onDelete: "set null" }),
    /** Name zum Zeitpunkt der Aktion (bleibt lesbar, auch wenn das Konto später fehlt) */
    werName: text("wer_name").notNull(),
    was: text("was").notNull(),
    ziel: text("ziel").notNull().default(""),
    art: text("art").notNull(),
    zeit: zeit("zeit").notNull().defaultNow(),
  },
  (t) => [index("protokoll_zeit_idx").on(t.zeit)],
);

/** Zuordnung für den Drizzle-Adapter von better-auth: Modellname (links) → Tabelle (rechts) */
export const authSchema = {
  user: konto,
  session: teamSitzung,
  account: anmeldeweg,
  verification: bestaetigung,
  twoFactor: zweiterFaktor,
  passkey,
  rateLimit: bremse,
};
