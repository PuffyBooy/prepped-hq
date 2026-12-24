/**
 * Wissen-Seiten aus Markdown-Dateien einspielen: `npx tsx --conditions=react-server scripts/wissen-import.ts [ordner]` (Standard: wissen-import/).
 * Im Docker-Betrieb: docker compose run --rm hq-app node_modules/.bin/tsx --conditions=react-server scripts/wissen-import.ts
 * Jede Datei ist eine Seite mit Kopf zwischen `---`: titel, bereich (firma|produkt|technik|marketing|support|team|besprechungen|berichte).
 * Gibt es zum Titel schon eine Seite, wird ihr Inhalt als neue Fassung ersetzt (nichts geht verloren), sonst wird sie angelegt.
 * Läuft als Owner (erstes Owner-Konto). Zweimal ausführen ist unschädlich. Keine Geheimnisse und keine privaten Angaben in die Dateien.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { db, schliesseDb } from "../lib/db";
import { konto, rolle, wissenSeite } from "../lib/db/schema";
import { zugriffFuerKonto } from "../lib/rechte";
import { seiteAnlegen, seiteSpeichern } from "../lib/wissen/schreiben";
import { bereichIds, kurzname } from "../lib/wissen-regeln";

function dateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((n) => {
    const p = join(ordner, n);
    return statSync(p).isDirectory() ? dateien(p) : p.endsWith(".md") && n !== "README.md" ? [p] : [];
  });
}

function lesen(pfad: string): { titel: string; bereich: string; inhalt: string } {
  const roh = readFileSync(pfad, "utf8");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(roh);
  if (!m) throw new Error(`${pfad}: Kopf mit titel und bereich fehlt.`);
  const kopf = Object.fromEntries((m[1] ?? "").split("\n").map((z) => [z.split(":")[0]?.trim() ?? "", z.slice(z.indexOf(":") + 1).trim().replace(/^"|"$/g, "")]));
  if (!kopf.titel) throw new Error(`${pfad}: titel fehlt.`);
  const bereich = kopf.bereich || "firma";
  if (!(bereichIds as readonly string[]).includes(bereich)) throw new Error(`${pfad}: Bereich „${bereich}“ gibt es nicht.`);
  return { titel: kopf.titel, bereich, inhalt: (m[2] ?? "").trim() };
}

async function main() {
  const ordner = process.argv[2] ?? "wissen-import";
  const [owner] = await db().select({ id: konto.id }).from(konto).innerJoin(rolle, eq(rolle.id, konto.rolleId)).where(eq(rolle.schluessel, "owner")).limit(1);
  if (!owner) throw new Error("Es gibt noch keinen Owner (npm run owner:erstellen).");
  const z = await zugriffFuerKonto(owner.id, new Date(), { ohneErklaerung: true });
  if (!z) throw new Error("Owner-Konto nicht gefunden.");
  let neu = 0, geaendert = 0, gleich = 0;
  for (const d of dateien(ordner).sort()) {
    const s = lesen(d);
    const [da] = await db().select().from(wissenSeite).where(eq(wissenSeite.pfad, kurzname(s.titel)));
    if (!da) {
      const a = await seiteAnlegen(z, { titel: s.titel, bereich: s.bereich });
      await seiteSpeichern(z, { id: a.id, inhalt: s.inhalt });
      neu++;
    } else if (da.inhaltMd.trim() !== s.inhalt) {
      await seiteSpeichern(z, { id: da.id, titel: s.titel, inhalt: s.inhalt, bereich: s.bereich as never });
      geaendert++;
    } else gleich++;
  }
  console.log(`Wissen: ${neu} neu, ${geaendert} aktualisiert, ${gleich} unverändert.`);
}

main().then(() => schliesseDb()).catch(async (f) => {
  console.error(f instanceof Error ? f.message : f);
  await schliesseDb();
  process.exit(1);
});
