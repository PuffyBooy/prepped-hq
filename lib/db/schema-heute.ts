import { boolean, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { konto, zeit } from "./schema-konto";

/**
 * Etappe 2: Benachrichtigungen (Glocke oben). Jede Person sieht nur ihre eigenen (konto_id).
 * `art` sagt, woher sie kommt (z. B. einladung, rolle, zugang, sicherheit); spätere Etappen ergänzen erwaehnung,
 * freigabe usw. `link` ist ein Pfad im HQ (nie eine fremde Adresse).
 */
export const benachrichtigung = pgTable(
  "benachrichtigung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kontoId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
    art: text("art").notNull(),
    text: text("text").notNull(),
    link: text("link"),
    gelesen: boolean("gelesen").notNull().default(false),
    erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
  },
  (t) => [index("benachrichtigung_konto_idx").on(t.kontoId, t.gelesen, t.erstelltAm)],
);
