import Link from "next/link";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";

// Der Seitenrahmen fragt die Anmeldung ab (Menü nach Rechten). Das passiert bei jeder Anfrage, nicht beim Bauen:
// sonst bräuchte `next build` eine Datenbank.
export const dynamic = "force-dynamic";

export default function NichtGefunden() {
  return (
    <Seitenrahmen seite="Nicht gefunden">
      <Seitenkopf titel="Nicht gefunden" satz="Diese Seite gibt es nicht." />
      <div className="inhalt">
        <div className="flaeche">
          <Leerzustand
            satz="Vielleicht ist der Link veraltet."
            aktion={
              <Link href="/" className="kn">
                Zur Startseite
              </Link>
            }
          />
        </div>
      </div>
    </Seitenrahmen>
  );
}
