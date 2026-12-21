import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { MARKE_KANAELE } from "@/lib/social-regeln";

/** Reine Regeln für scripts/marke-import.ts: welche Dateien des Stilguide-Ordners mit welchem Motiv und Kanal in den Marken-Ordner kommen */
export type Eintrag = { pfad: string; motiv: string; kanal: (typeof MARKE_KANAELE)[number]; stil?: string; thema?: string };

const NAMEN: Record<string, string> = {
  "retro-arcade": "Retro-Arcade", "kinetische-typo": "Kinetische Typo", "handy-pov": "Handy-POV", "duell-splitscreen": "Duell / Split-Screen",
  "karopapier-notizzettel": "Karopapier / Notizzettel", "was-waere-wenn-3d": "Was wäre wenn (3D)", "klassenchat-mix": "Klassenchat-Mix",
};
const TEIL: Record<string, string> = { "1-einstieg": "Einstieg", "2-mitte": "Mitte", "3-schluss": "Schluss" };
const schoen = (s: string) => s.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");

function dateien(ordner: string): string[] {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner).filter((n) => statSync(join(ordner, n)).isFile()).sort();
}

export function sammeln(wurzel: string): Eintrag[] {
  const l: Eintrag[] = [];
  for (const n of dateien(join(wurzel, "01-marke"))) {
    if (!n.endsWith(".png")) continue;
    l.push({ pfad: join(wurzel, "01-marke", n), motiv: `Marke: ${schoen(n)}`, kanal: "instagram" });
  }
  for (const k of ["instagram-karussell-100-woerter", "instagram-karussell-sorgen"]) {
    for (const n of dateien(join(wurzel, "02-bilder-beispiele", k))) l.push({ pfad: join(wurzel, "02-bilder-beispiele", k, n), motiv: `Beispiel Karussell ${schoen(k.replace("instagram-karussell-", ""))}: ${schoen(n)}`, kanal: "instagram" });
  }
  for (const n of dateien(join(wurzel, "02-bilder-beispiele", "linkedin"))) l.push({ pfad: join(wurzel, "02-bilder-beispiele", "linkedin", n), motiv: `Beispiel LinkedIn: ${schoen(n)}`, kanal: "linkedin" });
  for (const n of dateien(join(wurzel, "02-bilder-beispiele", "profilbilder"))) l.push({ pfad: join(wurzel, "02-bilder-beispiele", "profilbilder", n), motiv: `Profilbild: ${schoen(n)}`, kanal: "tiktok" });
  for (const n of dateien(join(wurzel, "03-video-beispiele"))) {
    if (!n.endsWith(".mp4")) continue;
    const m = /^stil-(.+?)_(.+)\.mp4$/.exec(n);
    const stil = m ? (NAMEN[m[1] ?? ""] ?? schoen(m[1] ?? n)) : schoen(n);
    l.push({ pfad: join(wurzel, "03-video-beispiele", n), motiv: `Stil: ${stil} (Beispielvideo${m ? `: ${schoen(m[2] ?? "")}` : ""})`, kanal: "tiktok", stil, ...(m ? { thema: schoen(m[2] ?? "") } : {}) });
  }
  for (const n of dateien(join(wurzel, "04-standbilder"))) {
    if (!/\.(jpg|jpeg|png)$/i.test(n) || n.startsWith("ALT_")) continue;
    const m = /^(.+?)_(\d-[a-z]+)\.jpg$/.exec(n);
    const kontakt = /^kontaktbogen_(.+)\.jpg$/.exec(n);
    const motiv = m ? `Stil: ${NAMEN[m[1] ?? ""] ?? schoen(m[1] ?? "")}, Standbild ${TEIL[m[2] ?? ""] ?? schoen(m[2] ?? "")}` : kontakt ? `Stil: ${NAMEN[kontakt[1] ?? ""] ?? schoen(kontakt[1] ?? "")}, Kontaktbogen` : `Standbild: ${schoen(n)}`;
    l.push({ pfad: join(wurzel, "04-standbilder", n), motiv, kanal: "tiktok" });
  }
  return l;
}
