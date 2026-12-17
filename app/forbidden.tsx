import Link from "next/link";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";

// Wird von forbidden() gezeigt (Status 403): angemeldet, aber ohne Recht für diesen Bereich.
export const dynamic = "force-dynamic";

export default function KeinZugriff() {
  return (
    <Seitenrahmen seite="Kein Zugriff">
      <Seitenkopf titel="Kein Zugriff" satz="Für diese Seite hast du keine Berechtigung." />
      <div className="inhalt">
        <div className="flaeche">
          <Leerzustand
            satz="Wenn du sie brauchst, frag Alex."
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
