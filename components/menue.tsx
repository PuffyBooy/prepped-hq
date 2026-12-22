"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Glocke } from "@/components/glocke";
import { Logo } from "@/components/logo";
import { Kuerzel } from "@/components/kuerzel";
import { Palette } from "@/components/palette";
import { MenueSymbol } from "@/components/menue-symbol";
import { menueFuerRolle } from "@/lib/menue";

export type MenuePerson = { id: string; name: string; rolle: string; farbe: string; rolleSchluessel?: string | null };

/**
 * Linke Spalte nach docs/SEITEN.md: Logo, Suche „Suchen & springen ⌘K“, Glocke mit Zahl, drei Gruppen (jede
 * einklappbar), das ganze Menü einklappbar, unten die angemeldete Person mit Rolle und Online-Status.
 * Punkte ohne Recht werden nicht angezeigt (`sichtbar` kommt vom Server, aus lib/rechte.ts); die Seite dahinter prüft
 * das Recht trotzdem selbst. Seiten, die es noch nicht gibt, stehen ausgegraut da.
 */
export function Menue({ sichtbar, person, eingeschraenkt = false }: { sichtbar: string[]; person: MenuePerson; eingeschraenkt?: boolean }) {
  const { verbunden } = useEchtzeit();
  const pfad = usePathname();
  // Am Rechner startet das Menü offen, am Handy (schmal) zu: sonst füllt es den ganzen Bildschirm.
  // Der Knopf schaltet beides um, das CSS (rahmen.css) wählt je nach Breite, was gilt.
  const [zu, setZu] = useState(false);
  const [handyOffen, setHandyOffen] = useState(false);
  // Menü je nach Rolle (lib/menue.ts): oben, was für die Rolle wichtig ist, der Rest eingeklappt. Die Rechte bleiben gleich.
  const ansicht = menueFuerRolle(person.rolleSchluessel ?? null, sichtbar);
  // Eingeklappt startet „Firma“ bzw. „Mehr“, außer die aktuelle Seite liegt darin
  const aktuell = (x: { href: string }) => x.href !== "/" && (pfad === x.href || pfad.startsWith(`${x.href}/`));
  const [gruppenZu, setGruppenZu] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(ansicht.zuStart.map((n) => [n, !ansicht.gruppen.find((g) => g.name === n)?.punkte.some(aktuell)])),
  );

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

      {eingeschraenkt ? null : (
        <div id="menue-werkzeuge" style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>
          <Palette klein={zu} />
          <Kuerzel sichtbar={sichtbar} />
          <Glocke klein={zu} />
        </div>
      )}

      {ansicht.gruppen.map((gruppe, nr) => {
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
                          <MenueSymbol name={punkt.symbol} />
                          {zu ? <span className="nur-screenreader">{punkt.name}</span> : <span>{punkt.name}</span>}
                        </Link>
                      ) : (
                        <span className="menue-knopf" aria-disabled="true" style={{ opacity: 0.45, cursor: "default" }}>
                          <MenueSymbol name={punkt.symbol} />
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

      <div className="menue-fuss">
        <Link href="/konto" className="menue-person" title={zu ? `${person.name} · ${person.rolle}` : undefined}>
          <Avatar name={person.name} farbe={person.farbe} groesse={28} />
          {zu ? null : (
            <span className="menue-person-text">
              <span className="menue-person-name">{person.name}</span>
              <span className="menue-person-rolle" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {person.rolle}
                {eingeschraenkt ? null : (
                  <>
                    {" ·"}
                    {/* Eigener Online-Status: Punkt UND Wort, nie nur Farbe */}
                    <span className="online-punkt" data-an={verbunden} aria-hidden="true" />
                    <span data-testid="eigener-status">{verbunden ? "online" : "offline"}</span>
                  </>
                )}
              </span>
            </span>
          )}
        </Link>
        {zu ? null : (
          <form action="/abmelden" method="post">
            <button type="submit" className="menue-knopf">
              Abmelden
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
