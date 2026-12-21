import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { eingerichteteInstallationen, INSTALLATION_COOKIE, installationAusCookie, mitInstallation } from "@/lib/integrationen/installationen";

/**
 * Welche Installation hat die Person gewählt? Gewählt wird per Cookie `hq_installation`; der Wert wird bei JEDEM Lesen gegen die
 * Liste der eingerichteten Installationen geprüft (alles andere = prepped.at). Das Cookie ist nur eine Auswahl, keine Berechtigung:
 * Rechte prüfen weiter die Seiten und Funktionen am Server.
 */
export const gewaehlteInstallation = cache(async (): Promise<string> => installationAusCookie((await cookies()).get(INSTALLATION_COOKIE)?.value));

/** Führt eine Seite oder Server-Action für die gewählte Installation aus (alle Lese- und Aktionsfunktionen darin gehen dorthin) */
export async function mitGewaehlterInstallation<T>(arbeit: () => Promise<T>): Promise<T> {
  return mitInstallation(await gewaehlteInstallation(), arbeit);
}

/** Für den Umschalter: nur Kennung und Name, nie Schlüssel oder Adresse; leer, solange weniger als 2 Installationen eingerichtet sind */
export async function umschalterDaten(): Promise<{ liste: { kennung: string; name: string }[]; aktiv: string } | null> {
  const liste = eingerichteteInstallationen().map((i) => ({ kennung: i.kennung, name: i.name }));
  if (liste.length < 2) return null;
  return { liste, aktiv: await gewaehlteInstallation() };
}
