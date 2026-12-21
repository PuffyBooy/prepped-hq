/**
 * Beispieldaten einspielen: `npm run seed`. Mehrfaches Ausführen ist unschädlich (vorhandene Werte bleiben).
 * Nur für die Entwicklung und Tests, nie echte Schülerdaten. Auf dem Live-Server nicht nötig.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { einstellung } from "../lib/db/schema";
import { EINSTELLUNGEN } from "../lib/db/seed-daten";
import { fristenSeed } from "../lib/db/seed-fristen";
import { berichtSeed } from "../lib/db/seed-bericht";
import { bereicheSeed } from "../lib/db/seed-bereiche";
import { kiSeed } from "../lib/db/seed-ki";
import { kalenderSeed } from "../lib/db/seed-kalender";
import { postfachSeed } from "../lib/db/seed-postfach";
import { preppedSeed } from "../lib/db/seed-prepped";
import { socialSeed } from "../lib/db/seed-social";
import { teamSeed } from "../lib/db/seed-team";
import { rollenSicherstellen } from "../lib/rollen-seed";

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

  // Beispiel-Team (erfundene Konten) nur beim Entwickeln: Auf dem Live-Server legt Alex sein Konto mit
  // `npm run owner:erstellen` an und lädt die anderen im HQ ein. HQ_SEED_TEAM=ja erzwingt es (z. B. für Tests im Container).
  if (process.env.NODE_ENV === "production" && process.env.HQ_SEED_TEAM !== "ja") {
    console.log("Beispiel-Team übersprungen (Betrieb). Mit HQ_SEED_TEAM=ja erzwingbar.");
  } else {
    await rollenSicherstellen(db);
    const { angelegt } = await teamSeed(db);
    if (angelegt.length === 0) console.log("Beispiel-Team ist schon da.");
    for (const k of angelegt) console.log(`  ${k.name} <${k.mail}>  Passwort (nur jetzt sichtbar): ${k.passwort}`);
    // Etappe 5: erfundene Anträge und Fristen (nur, wenn es noch keine gibt)
    const { angelegt: fristen } = await fristenSeed(db);
    console.log(fristen > 0 ? `Seed: ${fristen} Beispiel-Anträge und -Fristen angelegt.` : "Beispiel-Anträge sind schon da.");
    // Etappe 5: erfundene Termine (nur, wenn es noch keine gibt)
    const { angelegt: termine } = await kalenderSeed(db);
    console.log(termine > 0 ? `Seed: ${termine} Beispiel-Termine angelegt.` : "Beispiel-Termine sind schon da.");
    // Etappe 7: erfundene Adressen und Gespräche im Postfach (nur HQ-Daten, nichts auf dem Mail-Server)
    const { angelegt: postfach } = await postfachSeed(db);
    console.log(postfach > 0 ? `Seed: ${postfach} Beispiel-Einträge im Postfach angelegt.` : "Beispiel-Postfach ist schon da.");
    // Etappe 6: Beispiel-Kennzahlen im Zwischenspeicher, klar als „Beispieldaten“ markiert (echte Zahlen ersetzen sie sofort)
    const { angelegt: zahlen } = await preppedSeed(db);
    // Etappe 8: Beispiel-Meldungen, -Schulen, -Wünsche, -Umfragen (aus Prepped als Beispieldaten markiert)
    const { angelegt: bereiche } = await bereicheSeed(db);
    console.log(bereiche > 0 ? `Seed: ${bereiche} Beispiel-Einträge für Meldungen, Schulen, Roadmap und Umfragen angelegt.` : "Beispiele für Meldungen, Schulen, Roadmap sind schon da.");
    // Etappe 9: Beispiel-Posts, Ideen, Vorlagen und Wissen-Seiten (nichts davon ist „geplant“ oder an Buffer übergeben)
    const { angelegt: sozial } = await socialSeed(db);
    console.log(sozial > 0 ? `Seed: ${sozial} Beispiel-Einträge für Social Media, Marken-Ordner und Wissen angelegt.` : "Beispiele für Social und Wissen sind schon da.");
    // Etappe 10: Beispiel-Änderungen für Releases und ein Wochenbericht-Entwurf (als Beispiel markiert, nichts davon ist gepostet oder gesendet)
    const { angelegt: berichte } = await berichtSeed(db);
    console.log(berichte > 0 ? `Seed: ${berichte} Beispiel-Einträge für Releases und Wochenbericht angelegt.` : "Beispiele für Releases und Wochenbericht sind schon da.");
    // Etappe 11: Einstellungen für KI verbinden und ein offener Beispiel-Entwurf im KI-Protokoll (keine Verbindung, kein Token)
    const { angelegt: ki } = await kiSeed(db);
    console.log(ki > 0 ? `Seed: ${ki} Beispiel-Einträge im KI-Protokoll angelegt.` : "KI-Protokoll hat schon Einträge.");
    console.log(zahlen > 0 ? `Seed: ${zahlen} Beispiel-Kennzahlen (als Beispieldaten markiert) angelegt.` : "Beispiel-Kennzahlen sind schon da.");
  }
} catch (fehler) {
  console.error("Seed fehlgeschlagen:", fehler);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
