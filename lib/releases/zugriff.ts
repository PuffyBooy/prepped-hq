import "server-only";
import { istExtern } from "@/lib/chat/zugriff";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";

/**
 * Wer darf bei Releases was? Lesen setzt das Recht „Releases“ (lesen) voraus, Ändern und Posten „voll“. Externe haben hier nichts zu
 * suchen, auch wenn jemand ihrer Rolle den Bereich gibt (es gibt nichts, was ihnen „zugewiesen“ sein kann).
 */
export const KEIN_RELEASE = "Diese Änderung gibt es nicht.";
export const NUR_INTERN = "Das dürfen nur Teammitglieder, keine externen Konten.";

export function lesenPruefen(z: Zugriff): void {
  pruefe(z, "releases", "lesen");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

export function schreibenPruefen(z: Zugriff): void {
  pruefe(z, "releases", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}
