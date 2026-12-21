import "server-only";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { KeinZugriffFehler } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Gemeinsame Hilfen für Server-Actions. Eine Action gibt immer ein `Ergebnis` zurück (nie einen rohen Fehler an
 * den Browser): erwartete Fehler (falsche Eingabe, fehlendes Recht) mit deutschem Text, alles andere als
 * neutrale Meldung, die Einzelheiten stehen nur im Server-Protokoll.
 */

export type Ergebnis<T = Record<string, never>> = ({ ok: true } & T) | { ok: false; fehler: string };

export function fehlerText(fehler: unknown): string {
  if (fehler instanceof Eingabefehler || fehler instanceof KeinZugriffFehler) return fehler.message;
  console.error("Server-Action fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
  return "Das hat nicht geklappt. Bitte versuche es gleich noch einmal.";
}

/** Führt die Arbeit aus und macht aus Erfolg oder Fehler ein `Ergebnis` (Daten der Arbeit kommen mit zurück) */
export async function sicher(arbeit: () => Promise<void>): Promise<Ergebnis>;
export async function sicher<T extends Record<string, unknown>>(arbeit: () => Promise<T>): Promise<Ergebnis<T>>;
export async function sicher<T extends Record<string, unknown>>(arbeit: () => Promise<T | void>): Promise<Ergebnis<T>> {
  try {
    const wert = await arbeit();
    return { ok: true, ...((wert ?? {}) as T) };
  } catch (fehler) {
    return { ok: false, fehler: fehlerText(fehler) };
  }
}

/**
 * Wie `sicher`, aber für die vom Menschen gewählte Prepped-Installation (Cookie `hq_installation`, Etappe 15): Alles, was die Arbeit an Prepped
 * liest oder ausführt, geht an diese Installation, und das Protokoll nennt sie. Nur für Aktionen der Seiten, die Daten aus Prepped zeigen.
 */
export function sicherInstallation(arbeit: () => Promise<void>): Promise<Ergebnis>;
export function sicherInstallation<T extends Record<string, unknown>>(arbeit: () => Promise<T>): Promise<Ergebnis<T>>;
export function sicherInstallation<T extends Record<string, unknown>>(arbeit: () => Promise<T | void>): Promise<Ergebnis<T>> {
  return sicher(() => mitGewaehlterInstallation(arbeit) as Promise<T>);
}
