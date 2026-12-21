/**
 * pwa-icons.ts – erzeugt die PNG-Symbole für die Installation als App (public/icons/) aus dem Prepped-Zeichen.
 *
 *   npx tsx scripts/pwa-icons.ts
 *
 * Form und Farben kommen 1:1 aus app/icon.svg (das wiederum aus lib/logo.ts stammt, Herkunft: Prepped-Repo). Nichts wird
 * nachgezeichnet. „maskable“ hat keinen Eckenradius und das Zeichen kleiner, damit Android es beliebig zuschneiden kann.
 * Braucht Playwright mit Chromium (steht in den devDependencies). Die fertigen PNGs liegen im Repo; dieses Skript läuft nur,
 * wenn sich das Logo ändert.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const quelle = readFileSync("app/icon.svg", "utf8");
const zeichen = quelle.match(/<g transform="translate\(50 50\) scale\(1\.32\)[\s\S]*<\/g><\/svg>/)?.[0].replace("</svg>", "");
if (!zeichen) throw new Error("app/icon.svg hat ein unerwartetes Format.");

function svg(art: "rund" | "maskable"): string {
  const hintergrund = art === "rund" ? `<rect width="100" height="100" rx="20" fill="#f2f2ec"/>` : `<rect width="100" height="100" fill="#f2f2ec"/>`;
  const inhalt = art === "maskable" ? zeichen!.replace("scale(1.32)", "scale(1.0)") : zeichen!;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${hintergrund}${inhalt}</svg>`;
}

const ziele: { datei: string; groesse: number; art: "rund" | "maskable" }[] = [
  { datei: "symbol-192.png", groesse: 192, art: "rund" },
  { datei: "symbol-512.png", groesse: 512, art: "rund" },
  { datei: "symbol-maskable-512.png", groesse: 512, art: "maskable" },
  { datei: "apple-touch-180.png", groesse: 180, art: "maskable" },
];

mkdirSync("public/icons", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PFAD || undefined });
try {
  for (const z of ziele) {
    const seite = await browser.newPage({ viewport: { width: z.groesse, height: z.groesse } });
    await seite.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${z.groesse}px;height:${z.groesse}px}</style>${svg(z.art)}`);
    writeFileSync(`public/icons/${z.datei}`, await seite.screenshot({ omitBackground: true, type: "png" }));
    await seite.close();
  }
} finally {
  await browser.close();
}
console.log("Symbole geschrieben:", ziele.map((z) => z.datei).join(", "));
