/**
 * Social-Material in den Marken-Ordner einspielen: `npx tsx --conditions=react-server scripts/marke-import.ts <Stilguide-Ordner>`
 * Der Ordner ist der entpackte „Prepped-Social-Stilguide“ (01-marke, 02-bilder-beispiele, 03-video-beispiele, 04-standbilder).
 * Im Docker-Betrieb (Ordner als Volume einhängen):
 *   docker compose run --rm -v "$PWD/Prepped-Social-Stilguide:/stilguide:ro" hq-app node_modules/.bin/tsx --conditions=react-server scripts/marke-import.ts /stilguide
 * Die Dateien sind eigenes Material und sofort freigegeben (Owner). Gibt es schon eine Datei mit demselben Motiv, wird sie übersprungen
 * (zweimal ausführen ist unschädlich). SVG-Dateien nimmt der Marken-Ordner nicht (Skripte), die Logos kommen als PNG; die SVG-Logos
 * liefert die Seite selbst aus lib/logo.ts. Keine Geheimnisse und keine Schülerdaten in den Ordner legen.
 */
import { existsSync, readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { medienSpeichern } from "../lib/dateien-speicher";
import { db, schliesseDb } from "../lib/db";
import { konto, markeDatei, rolle } from "../lib/db/schema";
import { sammeln } from "../lib/marke-import-regeln";
import { MAX_DATEI_BYTES } from "../lib/social-regeln";

async function main() {
  const wurzel = process.argv[2];
  if (!wurzel || !existsSync(wurzel)) throw new Error("Bitte den entpackten Stilguide-Ordner angeben.");
  const [owner] = await db().select({ id: konto.id }).from(konto).innerJoin(rolle, eq(rolle.id, konto.rolleId)).where(eq(rolle.schluessel, "owner")).limit(1);
  if (!owner) throw new Error("Es gibt noch keinen Owner (npm run owner:erstellen).");
  let neu = 0, uebersprungen = 0, zuGross = 0;
  for (const e of sammeln(wurzel)) {
    const [da] = await db().select({ id: markeDatei.id }).from(markeDatei).where(and(eq(markeDatei.motiv, e.motiv)));
    if (da) { uebersprungen++; continue; }
    const bytes = new Uint8Array(readFileSync(e.pfad));
    if (bytes.byteLength > MAX_DATEI_BYTES) { zuGross++; console.warn(`Zu groß, übersprungen: ${e.pfad}`); continue; }
    const g = await medienSpeichern("marke", { groesse: bytes.byteLength, bytes });
    await db().insert(markeDatei).values({
      motiv: e.motiv, name: e.pfad.split("/").pop() ?? "datei", art: g.art, kanal: e.kanal, lizenz: "eigen", freigabe: "freigegeben", ...(g.art === "video" ? { stil: e.stil ?? "", thema: e.thema ?? "" } : {}),
      freigegebenVon: owner.id, mime: g.mime, groesse: bytes.byteLength, pfad: g.pfad, hochgeladenVon: owner.id,
    });
    neu++;
  }
  console.log(`Marken-Ordner: ${neu} neu, ${uebersprungen} schon da, ${zuGross} zu groß.`);
}

main().then(() => schliesseDb()).catch(async (f) => {
    console.error(f instanceof Error ? f.message : f);
    await schliesseDb();
    process.exit(1);
  });
