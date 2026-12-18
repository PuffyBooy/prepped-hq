"use client";

import type { Bereich } from "@/lib/aufgaben-board";
import type { ProjektZeile } from "@/lib/aufgaben-typen";

export type Zahlen = { meine: number; heute: number; ueber: number; alle: number; neu: number };

const gleich = (a: Bereich, b: Bereich) => a.art === b.art && (a.art !== "projekt" || (b.art === "projekt" && a.id === b.id));

/**
 * Linke Spalte: „Neu für dich“, Meine, Heute, Überfällig, Alle und die Projekte (Entwurf C). Die Auswahl steht als
 * Hintergrund UND Rand da, Überfälliges mit roter Zahl. Externe sehen nur „Meine“ (sie sehen nur ihnen Zugewiesenes).
 */
export function AufgabenLinks({
  bereich, zahlen, projekte, extern, darfAendern, beiWahl, beiNeuesProjekt,
}: {
  bereich: Bereich; zahlen: Zahlen; projekte: ProjektZeile[]; extern: boolean; darfAendern: boolean;
  beiWahl: (b: Bereich) => void; beiNeuesProjekt: () => void;
}) {
  const eintrag = (b: Bereich, name: string, zeichen: string, zahl: number, warn = false) => (
    <button key={name} type="button" className="chat-eintrag" aria-current={gleich(bereich, b) ? "true" : undefined} onClick={() => beiWahl(b)}>
      <span aria-hidden="true">{zeichen}</span>
      <span className="name">{name}</span>
      {zahl > 0 ? <span className="chat-zahl" style={warn ? { background: "var(--kritisch)", color: "#fff" } : undefined} aria-label={`${zahl}${warn ? " überfällig" : ""}`}>{zahl}</span> : null}
    </button>
  );
  return (
    <nav className="aufg-seite" aria-label="Bereiche und Projekte">
      {extern ? null : eintrag({ art: "neu" }, "Neu für dich", "★", zahlen.neu)}
      {eintrag({ art: "meine" }, "Meine", "@", zahlen.meine)}
      {extern ? null : (
        <>
          {eintrag({ art: "heute" }, "Heute", "○", zahlen.heute)}
          {eintrag({ art: "ueber" }, "Überfällig", "!", zahlen.ueber, true)}
          {eintrag({ art: "alle" }, "Alle", "≡", zahlen.alle)}
          <div className="chat-gruppe" style={{ marginTop: 8 }}>
            <h2 className="zt">Projekte</h2>
            {darfAendern ? <button type="button" className="kn" style={{ height: 26 }} onClick={beiNeuesProjekt}>+ Projekt</button> : null}
          </div>
          {projekte.length === 0 ? <p className="nb" style={{ padding: "4px 8px" }}>Noch keine Projekte.</p> : projekte.map((p) => eintrag({ art: "projekt", id: p.id }, p.name, "#", p.offen))}
        </>
      )}
    </nav>
  );
}
