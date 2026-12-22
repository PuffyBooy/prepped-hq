"use client";

import { useEffect, useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";

/**
 * Knopf für Heikles ohne „Rückgängig“ (z. B. Passkey entfernen): Der erste Klick fragt nach, der zweite führt aus.
 * Die Nachfrage verschwindet nach 5 Sekunden oder mit „Abbrechen“.
 */
export function ZweistufigKnopf({
  text, frage = "Wirklich?", ausfuehren, laedt = false, ariaLabel,
}: { text: string; frage?: string; ausfuehren: () => void; laedt?: boolean; ariaLabel?: string }) {
  const [fragt, setFragt] = useState(false);
  useEffect(() => {
    if (!fragt) return;
    const t = setTimeout(() => setFragt(false), 5000);
    return () => clearTimeout(t);
  }, [fragt]);

  if (!fragt) {
    return (
      <Ladeknopf laedt={laedt} onClick={() => setFragt(true)} aria-label={ariaLabel}>
        {text}
      </Ladeknopf>
    );
  }
  return (
    <span style={{ display: "inline-flex", gap: 6 }} role="group" aria-label={frage}>
      <button type="button" className="kn" onClick={() => { setFragt(false); ausfuehren(); }} autoFocus>
        {frage}
      </button>
      <button type="button" className="kn" onClick={() => setFragt(false)}>
        Abbrechen
      </button>
    </span>
  );
}
