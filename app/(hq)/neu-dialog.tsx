"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/dialog";

/** Platz für die Haupt-Aktion in der Kopfzeile (components/kopfzeile.tsx) */
function useKopfplatz(): HTMLElement | null {
  return useSyncExternalStore(
    () => () => {},
    () => document.getElementById("kopf-aktion"),
    () => null,
  );
}

/**
 * „+ Neu“ (die EINE Haupt-Aktion der Seite Heute): Aufgabe, Termin, Post-Idee, Nachricht (docs/SEITEN.md).
 * Diese Dinge gibt es erst mit ihren Etappen (4, 5, 9, 3). Bis dahin zeigt der Dialog ehrlich, wann was kommt,
 * statt Knöpfe ohne Wirkung zu zeigen. `neu` zeigt auf die Seite, die es schon gibt (Team & Zugänge: Person einladen).
 */
const ARTEN = [
  { name: "Aufgabe", etappe: 4 },
  { name: "Termin", etappe: 5 },
  { name: "Post-Idee", etappe: 9 },
  { name: "Nachricht", etappe: 3 },
];

export function NeuDialog({ darfEinladen }: { darfEinladen: boolean }) {
  const [offen, setOffen] = useState(false);
  const kopfplatz = useKopfplatz();
  return (
    <>
      {kopfplatz
        ? createPortal(
            <button type="button" className="kn voll" onClick={() => setOffen(true)} aria-haspopup="dialog">
              + Neu
            </button>,
            kopfplatz,
          )
        : null}
      <Dialog offen={offen} beiSchliessen={() => setOffen(false)} titel="Neu anlegen">
        <p className="nb" style={{ marginTop: 0 }}>Das gibt es noch nicht. Es kommt Etappe für Etappe dazu:</p>
        <ul style={{ margin: "0 0 12px", padding: 0, listStyle: "none" }}>
          {ARTEN.map((a) => (
            <li key={a.name} className="zeile" style={{ minHeight: 36 }}>
              <span style={{ flex: 1, fontWeight: 500 }}>{a.name}</span>
              <span className="nb">kommt in Etappe {a.etappe}</span>
            </li>
          ))}
        </ul>
        {darfEinladen ? (
          <Link href="/team" className="kn" onClick={() => setOffen(false)}>
            Stattdessen: Person einladen
          </Link>
        ) : null}
      </Dialog>
    </>
  );
}
