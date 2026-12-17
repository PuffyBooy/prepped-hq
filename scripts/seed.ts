/**
 * Beispieldaten einspielen: `npm run seed`. Mehrfaches Ausführen ist unschädlich (vorhandene Werte bleiben).
 * Nur für die Entwicklung und Tests, nie echte Schülerdaten. Auf dem Live-Server nicht nötig.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { einstellung } from "../lib/db/schema";
import { EINSTELLUNGEN } from "../lib/db/seed-daten";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL fehlt (siehe .env.example).");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  const db = drizzle(sql);
  for (const e of EINSTELLUNGEN) {
    // vorhandene Einstellungen nicht überschreiben (der Owner könnte sie schon geändert haben)
    await db.insert(einstellung).values({ schluessel: e.schluessel, wertJson: e.wert }).onConflictDoNothing({ target: einstellung.schluessel });
  }
  console.log(`Seed fertig: ${EINSTELLUNGEN.length} Einstellungen.`);
} catch (fehler) {
  console.error("Seed fehlgeschlagen:", fehler);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
