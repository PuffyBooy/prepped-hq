import { db } from "@/lib/db";
import { protokoll } from "@/lib/db/schema";

/**
 * Protokoll aller Admin-Aktionen (CLAUDE.md: „Jede Admin-Aktion … landet im Protokoll“). 1 Jahr aufbewahrt.
 * Jede Server-Action, die Rollen, Zugänge, Einladungen, Einstellungen oder Konten ändert, ruft `protokolliere` auf.
 */

export type ProtokollArt = "anmeldung" | "konto" | "rolle" | "recht" | "einladung" | "zugang" | "einstellung" | "sicherheit" | "chat" | "foerderung" | "kalender" | "postfach" | "prepped" | "meldung" | "schule" | "roadmap" | "umfrage" | "social" | "marke" | "wissen" | "release" | "bericht" | "ki" | "system";

export type Akteur = { id: string | null; name: string };

/** Das System selbst (Worker-Jobs, Skripte) */
export const SYSTEM: Akteur = { id: null, name: "System" };

/** Schreibt einen Eintrag. Ein Fehler hier darf die eigentliche Aktion nie verschlucken, wird aber laut gemeldet. */
export async function protokolliere(wer: Akteur, was: string, ziel: string, art: ProtokollArt): Promise<void> {
  try {
    await db().insert(protokoll).values({ wer: wer.id, werName: wer.name, was, ziel, art });
  } catch (fehler) {
    console.error("Protokoll konnte nicht geschrieben werden:", fehler instanceof Error ? fehler.message : fehler);
    throw fehler;
  }
}

/** Aufbewahrung: 1 Jahr (docs/ARCHITEKTUR.md). Löscht der Worker täglich. */
export const PROTOKOLL_TAGE = 365;
