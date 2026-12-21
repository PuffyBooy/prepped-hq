import { Seitenrahmen } from "@/components/seitenrahmen";
import { SkelettSeite } from "@/components/skelett";

/** Ladezustand: Menü und Kopf bleiben stehen, nur der Inhalt zeigt graue Platzhalterzeilen. */
export default function Laden() {
  return (
    <Seitenrahmen seite="KI verbinden">
      <SkelettSeite flaechen={2} />
    </Seitenrahmen>
  );
}
