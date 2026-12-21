"use client";

import type { ButtonHTMLAttributes } from "react";

/**
 * Knopf mit Ladezustand: Solange `laedt` gilt, ist er gesperrt (kein Doppelklick), zeigt ein Drehzeichen und
 * meldet `aria-busy`. `ladetext` ersetzt den Beschriftungstext (z. B. „Speichert …“). Klasse wie bei `.kn`.
 */
export function Ladeknopf({
  laedt = false, ladetext, children, className = "kn", disabled, type = "button", ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { laedt?: boolean; ladetext?: string }) {
  return (
    <button type={type} className={className} disabled={disabled || laedt} aria-busy={laedt} {...rest}>
      {laedt ? <span className="dreh" aria-hidden="true" /> : null}
      {laedt && ladetext ? ladetext : children}
    </button>
  );
}
