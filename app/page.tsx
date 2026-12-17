import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";

export const metadata = { title: "Heute" };

// Etappe 0: leere HQ-Seite mit Menü. Der Inhalt von „Heute“ kommt in Etappe 2.
export default function Heute() {
  return (
    <Seitenrahmen seite="Heute">
      <Seitenkopf titel="Heute" satz="Das Grundgerüst steht. Die Seiten kommen Etappe für Etappe dazu." />
    </Seitenrahmen>
  );
}
