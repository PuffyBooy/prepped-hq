"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { MENUE } from "@/lib/menue";

/**
 * Linke Spalte nach docs/SEITEN.md: Logo, Suche (⌘K kommt in Etappe 2), drei Gruppen (jede einklappbar),
 * das ganze Menü einklappbar. Seiten, die es noch nicht gibt, stehen ausgegraut da.
 */
export function Menue() {
  const pfad = usePathname();
  // Am Rechner startet das Menü offen, am Handy (schmal) zu: sonst füllt es den ganzen Bildschirm.
  // Der Knopf schaltet beides um, das CSS (rahmen.css) wählt je nach Breite, was gilt.
  const [zu, setZu] = useState(false);
  const [handyOffen, setHandyOffen] = useState(false);
  const [gruppenZu, setGruppenZu] = useState<Record<string, boolean>>({});

  return (
    <nav className="menue" aria-label="Hauptmenü" data-zu={zu} data-handy-offen={handyOffen}>
      <div className="menue-kopf">
        <Link href="/" className="menue-logo" aria-label="Prepped HQ, zur Startseite">
          <Logo hoehe={26} schlicht />
        </Link>
        <button
          type="button"
          className="menue-knopf icon"
          onClick={() => setZu(!zu)}
          aria-expanded={!zu}
          aria-label="Seitenleiste ein- oder ausklappen"
          data-nur="rechner"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
          </svg>
        </button>
        <button
          type="button"
          className="menue-knopf handy"
          onClick={() => setHandyOffen(!handyOffen)}
          aria-expanded={handyOffen}
          aria-controls="menue-punkte"
          data-nur="handy"
        >
          Menü
        </button>
      </div>

      {MENUE.map((gruppe, nr) => {
        const gruppeZu = gruppenZu[gruppe.name] === true;
        return (
          <div key={gruppe.name} id={nr === 0 ? "menue-punkte" : undefined}>
            {!zu && (
              <button
                type="button"
                className="menue-gruppe-kopf"
                aria-expanded={!gruppeZu}
                onClick={() => setGruppenZu({ ...gruppenZu, [gruppe.name]: !gruppeZu })}
              >
                <span>{gruppe.name}</span>
                <span aria-hidden="true">{gruppeZu ? "▸" : "▾"}</span>
              </button>
            )}
            {(zu || !gruppeZu) && (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {gruppe.punkte.map((punkt) => {
                  const aktiv = punkt.bereit && pfad === punkt.href;
                  return (
                    <li key={punkt.bereich}>
                      {punkt.bereit ? (
                        <Link
                          href={punkt.href}
                          className="menue-knopf"
                          aria-current={aktiv ? "page" : undefined}
                          title={zu ? punkt.name : undefined}
                        >
                          <span aria-hidden="true" style={{ width: 16, textAlign: "center", fontWeight: 600 }}>
                            {zu ? punkt.name.charAt(0) : "·"}
                          </span>
                          {zu ? <span className="nur-screenreader">{punkt.name}</span> : <span>{punkt.name}</span>}
                        </Link>
                      ) : (
                        <span className="menue-knopf" aria-disabled="true" style={{ opacity: 0.45, cursor: "default" }}>
                          <span aria-hidden="true" style={{ width: 16, textAlign: "center", fontWeight: 600 }}>
                            {zu ? punkt.name.charAt(0) : "·"}
                          </span>
                          {zu ? <span className="nur-screenreader">{punkt.name} (noch nicht gebaut)</span> : <span>{punkt.name}</span>}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
