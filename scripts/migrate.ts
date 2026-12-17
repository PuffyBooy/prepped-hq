/**
 * Wendet die Migrationen aus drizzle/ an: `npm run db:migrate`.
 * Läuft auch im Container (scripts/deploy.sh, Schritt „Migrationen“). Nur Ergänzungen, nie Löschen ohne Plan.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL fehlt (siehe .env.example).");
  process.exit(1);
}

// Eine einzige Verbindung reicht für Migrationen
const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  console.log("Migrationen sind eingespielt.");
} catch (fehler) {
  console.error("Migration fehlgeschlagen:", fehler);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
