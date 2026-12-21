import "server-only";
import { bereicheAbgleichen } from "@/lib/bereiche-abgleich";
import { fuerJedeInstallation } from "@/lib/integrationen/installationen";
import { preppedAbgleichen } from "@/lib/prepped-abgleich";

/**
 * Etappe 15: Die Abgleich-Jobs des Workers laufen für JEDE eingerichtete Installation (Schlüssel gesetzt), jede in ihrem Kontext:
 * eigener Schlüssel, eigener Zwischenspeicher, eigene Zeilen in der Datenbank. Fällt eine Installation aus, laufen die anderen weiter.
 * Ohne Schlüssel läuft nichts (wie bisher).
 */

export async function preppedAbgleichenAlle(jetzt: Date = new Date()): Promise<{ aktualisiert: number; alarme: number }> {
  const summe = { aktualisiert: 0, alarme: 0 };
  for (const r of await fuerJedeInstallation(() => preppedAbgleichen(jetzt))) {
    summe.aktualisiert += r.ergebnis?.aktualisiert ?? 0;
    summe.alarme += r.ergebnis?.alarme ?? 0;
  }
  return summe;
}

export async function bereicheAbgleichenAlle(jetzt: Date = new Date()): Promise<Awaited<ReturnType<typeof bereicheAbgleichen>>> {
  const summe = { meldungen: 0, alarme: 0, schulAnfragenNeu: 0, wuenscheNeu: 0, fehler: 0 };
  for (const r of await fuerJedeInstallation(() => bereicheAbgleichen(jetzt))) {
    if (!r.ergebnis) { summe.fehler++; continue; }
    for (const k of Object.keys(summe) as (keyof typeof summe)[]) summe[k] += r.ergebnis[k];
  }
  return summe;
}
