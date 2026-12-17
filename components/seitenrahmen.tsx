import type { ReactNode } from "react";
import { Kopfzeile } from "@/components/kopfzeile";
import { Menue } from "@/components/menue";

/**
 * Seitenrahmen: Menü links, rechts Kopfzeile + Inhalt. Höchstens zwei Spalten neben dem Menü (Regel 4),
 * dritte Spalten gehören ins Seitenpanel. `aktion` ist die EINE Haupt-Aktion der Seite (Limetten-Knopf).
 */
export function Seitenrahmen({
  seite,
  aktion,
  children,
}: {
  seite: string;
  aktion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rahmen">
      <a href="#inhalt" className="sprunglink">
        Zum Inhalt springen
      </a>
      <Menue />
      <div className="rahmen-haupt">
        <Kopfzeile seite={seite} aktion={aktion} />
        <main id="inhalt" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
