import type { ReactNode } from "react";
import { ThemeUmschalter } from "@/components/theme-umschalter";

/** Kopfzeile: Brotkrume „HQ / Seite“ links, rechts Hell/Dunkel und höchstens EINE Haupt-Aktion. */
export function Kopfzeile({ seite, aktion }: { seite: string; aktion?: ReactNode }) {
  return (
    <header className="kopfzeile">
      <nav aria-label="Brotkrume" className="brotkrume">
        HQ <span aria-hidden="true">/</span> <strong aria-current="page">{seite}</strong>
      </nav>
      <div className="platz" />
      <ThemeUmschalter />
      {/* Platz für die EINE Haupt-Aktion: entweder `aktion` (Server) oder ein Client-Teil der Seite, der hier einhakt */}
      <span id="kopf-aktion" style={{ display: "contents" }}>
        {aktion}
      </span>
    </header>
  );
}
