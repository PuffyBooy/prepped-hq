/**
 * Browser-Tests starten: `npm run test:e2e`. Braucht eine laufende App (HQ_URL = E2E_URL, Standard localhost:3040)
 * und DATABASE_URL auf eine Testdatenbank, denn die Tests LEEREN alle Tabellen der Etappe 1.
 * Zur Sicherheit weigert sich das Skript, gegen eine Datenbank zu laufen, die nicht lokal oder in CI liegt.
 */
import { spawnSync } from "node:child_process";

const url = process.env.DATABASE_URL ?? "";
const lokal = /@(127\.0\.0\.1|localhost|hq-db-dev|hq-db|postgres)(:\d+)?\//.test(url);
if (!url || (!lokal && !process.env.CI)) {
  console.error("Abbruch: DATABASE_URL fehlt oder zeigt nicht auf eine lokale Testdatenbank. Die Tests leeren die Tabellen.");
  process.exit(1);
}
const ergebnis = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(ergebnis.status ?? 1);
