import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Drizzle-Schema der HQ-Datenbank (docs/ARCHITEKTUR.md, Abschnitt „Datenbank“).
 * Alle Tabellen haben `id` (uuid), `erstellt_am` und wo sinnvoll `geaendert_am`.
 *
 * Etappe 0 legt nur die Tabellen an, die das Grundgerüst braucht: `einstellung` (Firmenname, Zeitzone …)
 * und `job` (Hintergrund-Jobs des Workers). Alle anderen Tabellen kommen mit der Etappe, die sie braucht
 * (Konten und Rechte in Etappe 1, Chat in Etappe 3 usw.).
 */

// Etappe 1: Konten, Rollen, Rechte, Einladungen, Zugänge, Protokoll
export * from "./schema-auth";
// Etappe 2: Benachrichtigungen
export * from "./schema-heute";
// Etappe 3: Chat
export * from "./schema-chat";
// Etappe 4: Aufgaben
export * from "./schema-aufgaben";
// Etappe 5: Fristen und Förderungen
export * from "./schema-fristen";
// Etappe 5: Kalender
export * from "./schema-kalender";
// Etappe 7: Postfach und Mail
export * from "./schema-postfach";
// Etappe 8: Meldungen, Schulen, Roadmap & Wünsche
export * from "./schema-bereiche";
// Etappe 9: Social Media, Marken-Ordner, Wissen
export * from "./schema-social";
// Etappe 10: Releases und Wochenbericht
export * from "./schema-bericht";
// Etappe 11: KI verbinden (MCP und OAuth)
export * from "./schema-ki";
// Etappe 6: Anbindung an Prepped (Zwischenspeicher, Grenzen, Notfall-Einsicht, DSGVO-Fristen)
export * from "./schema-prepped";

const zeitstempel = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Team · Firmenname, Zeitzone, Arbeitszeit, 2FA-Pflicht */
export const einstellung = pgTable("einstellung", {
  id: uuid("id").primaryKey().defaultRandom(),
  schluessel: text("schluessel").notNull().unique(),
  wertJson: jsonb("wert_json").notNull(),
  erstelltAm: zeitstempel("erstellt_am").notNull().defaultNow(),
  geaendertAm: zeitstempel("geaendert_am").notNull().defaultNow(),
});

/** Technik · Hintergrund-Jobs (Steuerung mit FOR UPDATE SKIP LOCKED, wie in Prepped; kein Redis) */
export const job = pgTable(
  "job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    art: text("art").notNull(),
    datenJson: jsonb("daten_json").notNull().default({}),
    /** wartet | laeuft | fertig | fehler */
    status: text("status").notNull().default("wartet"),
    versuche: integer("versuche").notNull().default(0),
    /** Sperre: läuft ein Job länger, wird er nach diesem Zeitpunkt erneut vergeben */
    laeuftAb: zeitstempel("laeuft_ab"),
    erstelltAm: zeitstempel("erstellt_am").notNull().defaultNow(),
    geaendertAm: zeitstempel("geaendert_am").notNull().defaultNow(),
  },
  (t) => [index("job_status_idx").on(t.status, t.laeuftAb)],
);
