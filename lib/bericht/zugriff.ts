import "server-only";
import { istExtern } from "@/lib/chat/zugriff";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";

/**
 * Wer darf beim Wochenbericht was? Lesen setzt das Recht „Wochenbericht“ (lesen) voraus, Ändern „voll“. PRÜFEN und SENDEN
 * (Mail an das Team, Nachricht in #general) darf nur der Owner (Alex), auch wenn jemand „voll“ hat: Der Bericht geht nur
 * nach Bestätigung durch einen Menschen nach außen (CLAUDE.md). Externe haben hier nichts zu suchen.
 */
export const KEIN_BERICHT = "Diesen Bericht gibt es nicht.";
export const NUR_INTERN = "Das dürfen nur Teammitglieder, keine externen Konten.";
export const NUR_OWNER_SENDEN = "Prüfen und Senden darf nur Alex (Owner).";

export function lesenPruefen(z: Zugriff): void {
  pruefe(z, "bericht", "lesen");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

export function schreibenPruefen(z: Zugriff): void {
  pruefe(z, "bericht", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

export function sendenPruefen(z: Zugriff): void {
  schreibenPruefen(z);
  if (!z.istOwner) throw new KeinZugriffFehler(NUR_OWNER_SENDEN);
}
