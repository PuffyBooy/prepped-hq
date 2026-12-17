import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Datenbank-Verbindung (PostgreSQL 17, eigene HQ-Datenbank). Wird erst beim ersten Zugriff geöffnet,
 * damit `next build` ohne Datenbank läuft. Nur auf dem Server benutzen, nie in Client-Komponenten.
 */

type Verbindung = { sql: postgres.Sql; db: PostgresJsDatabase<typeof schema> };

// Im Dev-Modus lädt Next Module neu: die Verbindung hängt deshalb an globalThis, sonst gäbe es immer mehr davon.
const global = globalThis as unknown as { __hqDb?: Verbindung };

export function verbinde(url = process.env.DATABASE_URL): Verbindung {
  if (!url) throw new Error("DATABASE_URL fehlt (siehe .env.example).");
  const sql = postgres(url, {
    max: Number(process.env.DB_VERBINDUNGEN) || 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return { sql, db: drizzle(sql, { schema }) };
}

function verbindung(): Verbindung {
  global.__hqDb ??= verbinde();
  return global.__hqDb;
}

export function db() {
  return verbindung().db;
}

/** Schließt die Verbindung (Skripte und Worker beim Beenden). */
export async function schliesseDb() {
  const v = global.__hqDb;
  global.__hqDb = undefined;
  if (v) await v.sql.end({ timeout: 5 });
}
