import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Gemeinsamer Zustand der Browser-Tests (Passwörter der Testkonten, Einladungs-Links). Liegt in einer Datei, weil
 * Playwright jede Testdatei einzeln lädt. Die Datei ist in .gitignore und wird vor jedem Lauf neu geschrieben.
 * Alle Werte sind zufällig erzeugt und nur für die Testdatenbank gültig.
 */
const DATEI = "e2e/.zustand.json";

export type Zustand = {
  alexPw: string;
  jonasPw: string;
  links: Record<string, string>;
  /** TOTP-Schlüssel und Ersatzcodes der Testkonten (aus den Einrichten-Tests, nur für die Testdatenbank) */
  geheimnisse: Record<string, string>;
};

export function zustandLesen(): Zustand {
  if (!existsSync(DATEI)) throw new Error("e2e/.zustand.json fehlt: Das globale Setup ist nicht gelaufen.");
  return JSON.parse(readFileSync(DATEI, "utf-8")) as Zustand;
}

export function zustandSchreiben(z: Zustand): void {
  writeFileSync(DATEI, JSON.stringify(z), { mode: 0o600 });
}

export function linkMerken(name: string, link: string): void {
  const z = zustandLesen();
  z.links[name] = link;
  zustandSchreiben(z);
}

export function geheimnisMerken(name: string, wert: string): void {
  const z = zustandLesen();
  z.geheimnisse[name] = wert;
  zustandSchreiben(z);
}
