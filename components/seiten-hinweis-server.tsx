import { SeitenHinweis } from "@/components/seiten-hinweis";
import { gesehenListe } from "@/lib/hinweise";
import type { HinweisSeite } from "@/lib/hinweise-regeln";

/** Server-Teil: entscheidet, ob die Zeile gezeigt wird (nur wenn die Person sie noch nicht weggeklickt hat). */
export async function SeitenHinweisServer({ seite, kontoId }: { seite: HinweisSeite; kontoId: string }) {
  const gesehen = await gesehenListe(kontoId);
  return <SeitenHinweis seite={seite} zeigen={!gesehen.has(`hinweis:${seite}`)} besucht={gesehen.has(`besucht:${seite}`)} />;
}
