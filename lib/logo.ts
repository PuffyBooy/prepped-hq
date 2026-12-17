/**
 * Herkunft: PuffyBooy/Prepped, lib/logo.ts (1:1 übernommen, Form und Farben unverändert; Stand 17.12.2026).
 * Nicht nachzeichnen. Ändert sich das Logo in Prepped, diese Datei dort neu kopieren.
 */

/**
 * Das Prepped-Logo (Etappe 6, Richtung 8e „Sticker“): ein um 9° gedrehtes Limetten-Kästchen mit Haken, hartem Schatten
 * und drei Funkenstrichen, daneben die Wortmarke „prepped“ (Inter Tight Extrabold) mit feiner Limetten-Unterkante.
 *
 * EINZIGE Quelle der Form. components/Logo.tsx, app/opengraph-image.tsx, app/icon.svg und die PNG-Symbole in public/
 * (scripts/logo-bilder.ts) bauen alles hieraus. Ändert sich das Logo: Werte hier tauschen, dann
 * `npx tsx scripts/logo-bilder.ts` – fertig.
 *
 * Die Teile tragen Klassen (logo-schatten, logo-funken, logo-schrift), damit die App sie per CSS umfärben kann
 * (dunkel: Schatten und Schrift Papier, Funken Limette – app/globals.css). Die Farben in den Attributen gelten für Hell
 * und überall dort, wo kein CSS greift (Vorschaubild, Symbole). Die Schrift ist als Umriss hinterlegt
 * (Inter Tight 800, 46 px, Laufweite −1,8), damit das Logo überall gleich aussieht.
 */

export const FARBE = { tinte: "#111111", papier: "#f2f2ec", limette: "#c6f432" } as const;

/** Das Kästchen im Raster 100 × 100 */
export const ZEICHEN = {
  drehung: "rotate(-9 50 52)",
  schatten: { x: 30, y: 32, b: 50, h: 50, rx: 12 },
  kasten: { x: 24, y: 26, b: 50, h: 50, rx: 12 },
  haken: "M36.5 52 L45.5 60.5 L62 41.5",
  /** Funkenstriche (leer = keine) */
  funken: "M79.63 15.4 L83.39 8.34 M84.39 20 L91.32 16 M85.99 26.42 L93.99 26.7",
  funkenStrich: 4.2,
} as const;

/** Strichstärken des Kästchens (Rand, Haken) – kleiner gezeigt braucht es kräftigere Linien */
type Linien = { rand: number; haken: number };

/** Wortmarke: Kästchen (68 px im Raster 257.53 × 64) + Schrift */
export const WORTMARKE = {
  /** mit Versatz (und Funken, falls die Form welche hat) */
  viewBox: { x: 13, y: 0.3, b: 238, h: 60.2 },
  /** schlicht (kleine Größen, z. B. Kopfzeile): ohne Funken und Versatz, enger zugeschnitten */
  viewBoxSchlicht: { x: 13, y: 9.8, b: 238, h: 48.2 },
  zeichen: { x: 0, y: -4, groesse: 72, linien: { rand: 4.5, haken: 8.5 } as Linien },
  /** „prepped“ als Umriss */
  schrift: "M81.9 57.39V22.89H89.78V27.21H90.05Q90.53 26.06 91.44 24.99Q92.35 23.92 93.76 23.25Q95.17 22.57 97.15 22.57Q99.78 22.57 102.05 23.95Q104.32 25.33 105.72 28.18Q107.12 31.04 107.12 35.48Q107.12 39.74 105.78 42.61Q104.43 45.48 102.15 46.92Q99.87 48.36 97.09 48.36Q95.21 48.36 93.81 47.73Q92.41 47.1 91.48 46.09Q90.55 45.08 90.05 43.92H89.88V57.39ZM94.33 42.13Q95.82 42.13 96.83 41.31Q97.85 40.48 98.38 38.98Q98.91 37.47 98.91 35.47Q98.91 33.45 98.38 31.95Q97.85 30.45 96.84 29.63Q95.83 28.8 94.33 28.8Q92.87 28.8 91.83 29.61Q90.79 30.42 90.24 31.92Q89.69 33.41 89.69 35.47Q89.69 37.49 90.25 38.98Q90.8 40.48 91.84 41.3Q92.88 42.13 94.33 42.13ZM108.15 48V22.89H115.89V27.5H116.16Q116.84 24.99 118.4 23.78Q119.95 22.57 122 22.57Q122.56 22.57 123.15 22.64Q123.74 22.71 124.24 22.86V29.79Q123.66 29.58 122.74 29.48Q121.82 29.38 121.1 29.38Q119.68 29.38 118.55 30.01Q117.42 30.64 116.78 31.76Q116.14 32.88 116.14 34.37V48ZM134.86 48.47Q130.92 48.47 128.07 46.91Q125.21 45.36 123.69 42.46Q122.17 39.56 122.17 35.54Q122.17 31.66 123.69 28.74Q125.22 25.83 128.01 24.2Q130.8 22.57 134.58 22.57Q137.26 22.57 139.48 23.41Q141.71 24.25 143.34 25.88Q144.97 27.52 145.86 29.9Q146.75 32.29 146.75 35.39V37.38H124.94V32.76H142.95L139.22 33.84Q139.22 32.12 138.7 30.89Q138.19 29.66 137.17 29Q136.16 28.33 134.65 28.33Q133.15 28.33 132.12 29Q131.09 29.67 130.55 30.87Q130.02 32.07 130.02 33.71V37.02Q130.02 38.78 130.64 40.05Q131.26 41.33 132.39 42.02Q133.51 42.71 135.01 42.71Q136.04 42.71 136.89 42.41Q137.74 42.12 138.35 41.55Q138.96 40.97 139.27 40.16L146.59 40.37Q146.14 42.83 144.61 44.66Q143.09 46.48 140.62 47.47Q138.15 48.47 134.86 48.47ZM147.7 57.39V22.89H155.59V27.21H155.85Q156.34 26.06 157.24 24.99Q158.15 23.92 159.56 23.25Q160.97 22.57 162.95 22.57Q165.58 22.57 167.85 23.95Q170.12 25.33 171.52 28.18Q172.92 31.04 172.92 35.48Q172.92 39.74 171.58 42.61Q170.23 45.48 167.95 46.92Q165.67 48.36 162.89 48.36Q161.01 48.36 159.61 47.73Q158.21 47.1 157.28 46.09Q156.35 45.08 155.85 43.92H155.68V57.39ZM160.13 42.13Q161.62 42.13 162.63 41.31Q163.65 40.48 164.18 38.98Q164.71 37.47 164.71 35.47Q164.71 33.45 164.18 31.95Q163.65 30.45 162.64 29.63Q161.63 28.8 160.13 28.8Q158.67 28.8 157.63 29.61Q156.6 30.42 156.05 31.92Q155.5 33.41 155.5 35.47Q155.5 37.49 156.05 38.98Q156.6 40.48 157.64 41.3Q158.68 42.13 160.13 42.13ZM173.95 57.39V22.89H181.84V27.21H182.11Q182.59 26.06 183.5 24.99Q184.4 23.92 185.81 23.25Q187.22 22.57 189.21 22.57Q191.83 22.57 194.1 23.95Q196.37 25.33 197.77 28.18Q199.18 31.04 199.18 35.48Q199.18 39.74 197.83 42.61Q196.48 45.48 194.21 46.92Q191.93 48.36 189.14 48.36Q187.26 48.36 185.86 47.73Q184.47 47.1 183.54 46.09Q182.61 45.08 182.11 43.92H181.94V57.39ZM186.38 42.13Q187.87 42.13 188.89 41.31Q189.9 40.48 190.43 38.98Q190.97 37.47 190.97 35.47Q190.97 33.45 190.44 31.95Q189.91 30.45 188.89 29.63Q187.88 28.8 186.38 28.8Q184.92 28.8 183.89 29.61Q182.85 30.42 182.3 31.92Q181.75 33.41 181.75 35.47Q181.75 37.49 182.3 38.98Q182.85 40.48 183.89 41.3Q184.93 42.13 186.38 42.13ZM211.94 48.47Q208 48.47 205.14 46.91Q202.29 45.36 200.77 42.46Q199.24 39.56 199.24 35.54Q199.24 31.66 200.77 28.74Q202.3 25.83 205.09 24.2Q207.87 22.57 211.66 22.57Q214.33 22.57 216.56 23.41Q218.79 24.25 220.42 25.88Q222.05 27.52 222.93 29.9Q223.82 32.29 223.82 35.39V37.38H202.02V32.76H220.03L216.3 33.84Q216.3 32.12 215.78 30.89Q215.26 29.66 214.25 29Q213.24 28.33 211.73 28.33Q210.23 28.33 209.2 29Q208.16 29.67 207.63 30.87Q207.1 32.07 207.1 33.71V37.02Q207.1 38.78 207.72 40.05Q208.34 41.33 209.46 42.02Q210.59 42.71 212.08 42.71Q213.12 42.71 213.97 42.41Q214.82 42.12 215.43 41.55Q216.04 40.97 216.35 40.16L223.67 40.37Q223.21 42.83 221.69 44.66Q220.16 46.48 217.7 47.47Q215.23 48.47 211.94 48.47ZM233.85 48.36Q231.08 48.36 228.79 46.92Q226.51 45.48 225.16 42.61Q223.81 39.74 223.81 35.48Q223.81 31.04 225.22 28.18Q226.62 25.33 228.9 23.95Q231.17 22.57 233.78 22.57Q235.77 22.57 237.18 23.25Q238.59 23.92 239.5 24.99Q240.42 26.06 240.88 27.21H241.05V14.53H249.04V48H241.15V43.92H240.88Q240.38 45.08 239.45 46.09Q238.52 47.1 237.14 47.73Q235.75 48.36 233.85 48.36ZM236.61 42.13Q238.06 42.13 239.1 41.3Q240.14 40.48 240.69 38.98Q241.24 37.49 241.24 35.47Q241.24 33.41 240.69 31.92Q240.15 30.42 239.11 29.61Q238.07 28.8 236.61 28.8Q235.13 28.8 234.11 29.63Q233.08 30.45 232.55 31.95Q232.02 33.45 232.02 35.47Q232.02 37.47 232.56 38.98Q233.09 40.48 234.11 41.31Q235.14 42.13 236.61 42.13Z",
  /** Limetten-Versatz: nur als feine Unterkante */
  versatz: { dx: 0, dy: 2.6, strich: 0.6 },
} as const;

/** Nur das Kästchen auf einer Fläche 100 × 100 – App-Symbol und Favicon */
export type SymbolForm = { rundung: number; verschieben: string; linien: Linien; funken: boolean; schatten: boolean };
/** App-Symbol (ab 180 px) */
export const SYMBOL: SymbolForm = { rundung: 22.5, verschieben: "translate(-2 2)", linien: { rand: 4.5, haken: 8.5 }, funken: true, schatten: true };
/** Favicon (16–32 px): größer, kräftiger, ohne Funken */
export const FAVICON: SymbolForm = { rundung: 20, verschieben: "translate(50 50) scale(1.32) translate(-53 -55)", linien: { rand: 6, haken: 11.5 }, funken: false, schatten: true };

const z = ZEICHEN;

/** Kästchen (Raster 100) als SVG-Teile */
export function zeichenTeile({ linien, funken, schatten = true }: { linien: Linien; funken: boolean; schatten?: boolean }) {
  return (
    `<g transform="${z.drehung}">` +
    (schatten ? `<rect class="logo-schatten" x="${z.schatten.x}" y="${z.schatten.y}" width="${z.schatten.b}" height="${z.schatten.h}" rx="${z.schatten.rx}" fill="${FARBE.tinte}"/>` : "") +
    `<rect x="${z.kasten.x}" y="${z.kasten.y}" width="${z.kasten.b}" height="${z.kasten.h}" rx="${z.kasten.rx}" fill="${FARBE.limette}" stroke="${FARBE.tinte}" stroke-width="${linien.rand}"/>` +
    `<path d="${z.haken}" fill="none" stroke="${FARBE.tinte}" stroke-width="${linien.haken}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</g>` +
    (funken && z.funken ? `<path class="logo-funken" d="${z.funken}" fill="none" stroke="${FARBE.tinte}" stroke-width="${z.funkenStrich}" stroke-linecap="round"/>` : "")
  );
}

/** Innenleben der Wortmarke (ohne <svg>-Hülle) – für components/Logo.tsx */
export function wortmarkeTeile({ schlicht = false }: { schlicht?: boolean } = {}) {
  const w = WORTMARKE;
  const zz = w.zeichen;
  return (
    `<svg x="${zz.x}" y="${zz.y}" width="${zz.groesse}" height="${zz.groesse}" viewBox="0 0 100 100" overflow="visible">${zeichenTeile({ linien: zz.linien, funken: !schlicht })}</svg>` +
    (schlicht ? "" : `<path class="logo-versatz" transform="translate(${w.versatz.dx} ${w.versatz.dy})" d="${w.schrift}" fill="${FARBE.limette}" stroke="${FARBE.limette}" stroke-width="${w.versatz.strich}"/>`) +
    `<path class="logo-schrift" d="${w.schrift}" fill="${FARBE.tinte}"/>`
  );
}

/** viewBox und Seitenverhältnis der Wortmarke */
export function wortmarkeRahmen(schlicht = false) {
  const v = schlicht ? WORTMARKE.viewBoxSchlicht : WORTMARKE.viewBox;
  return { viewBox: `${v.x} ${v.y} ${v.b} ${v.h}`, verhaeltnis: v.b / v.h };
}

/** Wortmarke als ganze SVG-Datei (Vorschaubild, Presse) */
export function wortmarkeSvg({ hoehe = 64, schlicht = false }: { hoehe?: number; schlicht?: boolean } = {}) {
  const r = wortmarkeRahmen(schlicht);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.viewBox}" width="${Math.round(hoehe * r.verhaeltnis)}" height="${hoehe}" role="img" aria-label="prepped">${wortmarkeTeile({ schlicht })}</svg>`;
}

/**
 * Symbol als SVG-Datei. vollflaeche: ohne Rundung bis an den Rand (Apple-Symbol, Android „maskable“);
 * massstab verkleinert das Zeichen um die Mitte (Schutzzone für „maskable“).
 */
export function symbolSvg(s: SymbolForm, { groesse = 512, vollflaeche = false, massstab = 1 }: { groesse?: number; vollflaeche?: boolean; massstab?: number } = {}) {
  const rand = 50 - 50 * massstab;
  const verschieben = (massstab === 1 ? "" : `translate(${rand} ${rand}) scale(${massstab}) `) + s.verschieben;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${groesse}" height="${groesse}">` +
    `<rect width="100" height="100"${vollflaeche ? "" : ` rx="${s.rundung}"`} fill="${FARBE.papier}"/>` +
    `<g transform="${verschieben}">${zeichenTeile({ linien: s.linien, funken: s.funken, schatten: s.schatten })}</g></svg>`
  );
}

/** Bild als data:-URL (für next/og, das kein verschachteltes SVG mit Klassen kennt) */
export const alsDatenUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
