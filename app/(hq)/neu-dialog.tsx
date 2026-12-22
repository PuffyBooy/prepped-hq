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
 * Nachricht (Chat, Etappe 3), Aufgabe (Etappe 4) und Termin (Etappe 5) führen auf ihre Seite. Die Post-Idee kommt mit Etappe 9; bis dahin zeigt der Dialog ehrlich, wann was kommt, statt Knöpfe ohne Wirkung zu zeigen.
 * Dazu die Seite, die es schon gibt (Team & Zugänge: Person einladen).
 */

export function NeuDialog({ darfEinladen, darfChat, darfAufgabe, darfTermin }: { darfEinladen: boolean; darfChat: boolean; darfAufgabe: boolean; darfTermin: boolean }) {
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
        {darfAufgabe ? (
          <Link href="/aufgaben" className="kn voll" style={{ marginBottom: 8 }} onClick={() => setOffen(false)}>
            Aufgabe anlegen
          </Link>
        ) : null}
        {darfTermin ? (
          <Link href="/kalender?neu=1" className="kn voll" style={{ marginBottom: 8 }} onClick={() => setOffen(false)}>
            Termin anlegen
          </Link>
        ) : null}
        {darfChat ? (
          <Link href="/chat" className="kn voll" style={{ marginBottom: 12 }} onClick={() => setOffen(false)}>
            Nachricht schreiben (Chat)
          </Link>
        ) : null}
        {darfEinladen ? (
          <Link href="/team" className="kn" onClick={() => setOffen(false)}>
            Stattdessen: Person einladen
          </Link>
        ) : null}
      </Dialog>
    </>
  );
}
