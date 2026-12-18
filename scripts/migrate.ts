/**
 * Wendet die Migrationen aus drizzle/ an: `npm run db:migrate`.
 * Läuft auch im Container (scripts/deploy.sh, Schritt „Migrationen“). Nur Ergänzungen, nie Löschen ohne Plan.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { standardKanaeleSicherstellen } from "../lib/chat/standard";
import { rollenSicherstellen } from "../lib/rollen-seed";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL fehlt (siehe .env.example).");
  process.exit(1);
}

// Eine einzige Verbindung reicht für Migrationen
const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  const db = drizzle(sql);
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Migrationen sind eingespielt.");
  // Grundausstattung: feste Rollen und ihre Standard-Rechte (ohne sie kann sich niemand anmelden)
  await rollenSicherstellen(db);
  console.log("Rollen und Standard-Rechte sind da.");
  // Chat (Etappe 3): Standard-Kanäle aus entwurf/BRIEF.md, schon vorhandene bleiben unberührt
  await standardKanaeleSicherstellen(db);
  console.log("Standard-Kanäle sind da.");
} catch (fehler) {
  console.error("Migration fehlgeschlagen:", fehler);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
