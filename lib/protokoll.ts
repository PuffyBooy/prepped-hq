import { like, not } from "drizzle-orm";
import { db } from "@/lib/db";
import { protokoll } from "@/lib/db/schema";
import { aktiveInstallation, installationFinden, STANDARD_INSTALLATION } from "@/lib/integrationen/installationen";

/**
 * Protokoll aller Admin-Aktionen (CLAUDE.md: „Jede Admin-Aktion … landet im Protokoll“). 1 Jahr aufbewahrt.
 * Jede Server-Action, die Rollen, Zugänge, Einladungen, Einstellungen oder Konten ändert, ruft `protokolliere` auf.
 */

export type ProtokollArt = "anmeldung" | "konto" | "rolle" | "recht" | "einladung" | "zugang" | "einstellung" | "sicherheit" | "chat" | "foerderung" | "kalender" | "postfach" | "prepped" | "meldung" | "schule" | "roadmap" | "umfrage" | "social" | "marke" | "wissen" | "release" | "bericht" | "ki" | "system";

export type Akteur = { id: string | null; name: string };

/** Das System selbst (Worker-Jobs, Skripte) */
export const SYSTEM: Akteur = { id: null, name: "System" };

/** Etappe 15: Einträge zu einer anderen Installation als prepped.at nennen sie am Ende des Ziels (prepped.at bleibt unverändert) */
export const INSTALLATION_MARKE = " · Installation: ";
const MIT_INSTALLATION: readonly ProtokollArt[] = ["prepped", "meldung", "schule", "roadmap", "umfrage"];
export function zielMitInstallation(ziel: string, art: ProtokollArt): string {
  const kennung = aktiveInstallation();
  if (kennung === STANDARD_INSTALLATION || !MIT_INSTALLATION.includes(art)) return ziel;
  return `${ziel}${INSTALLATION_MARKE}${installationFinden(kennung)?.name ?? kennung}`;
}

/** Bedingung für Abfragen des Protokolls: nur Einträge der aktiven Installation (prepped.at = alle ohne Marke) */
export function installationBedingung() {
  const kennung = aktiveInstallation();
  return kennung === STANDARD_INSTALLATION
    ? not(like(protokoll.ziel, `%${INSTALLATION_MARKE}%`))
    : like(protokoll.ziel, `%${INSTALLATION_MARKE}${installationFinden(kennung)?.name ?? kennung}`);
}

/** Schreibt einen Eintrag. Ein Fehler hier darf die eigentliche Aktion nie verschlucken, wird aber laut gemeldet. */
export async function protokolliere(wer: Akteur, was: string, ziel: string, art: ProtokollArt): Promise<void> {
  try {
    await db().insert(protokoll).values({ wer: wer.id, werName: wer.name, was, ziel: zielMitInstallation(ziel, art), art });
  } catch (fehler) {
    console.error("Protokoll konnte nicht geschrieben werden:", fehler instanceof Error ? fehler.message : fehler);
    throw fehler;
  }
}

/** Aufbewahrung: 1 Jahr (docs/ARCHITEKTUR.md). Löscht der Worker täglich. */
export const PROTOKOLL_TAGE = 365;
