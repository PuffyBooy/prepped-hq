/**
 * Datum und Zeit für die Oberfläche: Deutsch (Österreich), immer Wiener Zeit (CLAUDE.md: `16.12.2026`, `18:00`).
 * Die Zeitzone steht fest drin, damit Server und Browser dasselbe anzeigen (sonst gäbe es Hydration-Fehler).
 */
const ZONE = "Europe/Vienna";

const kurz = new Intl.DateTimeFormat("de-AT", { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const mitZeit = new Intl.DateTimeFormat("de-AT", { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const uhr = new Intl.DateTimeFormat("de-AT", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const tagIso = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

type Eingabe = Date | string | number | null | undefined;

/** Der Wiener Kalendertag als „2026-12-16“ (so sind Fristen von Aufgaben gespeichert) */
export function wienerTag(wert: Date | string | number = new Date()): string {
  return tagIso.format(new Date(wert));
}

/** „18:00“ oder „–“ (Wiener Zeit) */
export function uhrzeit(wert: Eingabe): string {
  return wert ? uhr.format(new Date(wert)) : "–";
}

/** „16.12.2026“ oder „–“ */
export function datumKurz(wert: Eingabe): string {
  return wert ? kurz.format(new Date(wert)) : "–";
}

/** „16.12.2026, 18:00“ oder „–“ */
export function datumZeit(wert: Eingabe): string {
  return wert ? mitZeit.format(new Date(wert)) : "–";
}

/** „2027-01-31“ für <input type="date"> (in Wiener Zeit) oder „“ */
export function datumFuerFeld(wert: Eingabe): string {
  if (!wert) return "";
  const teile = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(wert));
  return teile;
}
