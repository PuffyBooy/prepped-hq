"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * Suchfeld + eingeklappter Filter (Regel 3): sichtbar nur das Suchfeld und der Knopf „Filter“ mit der Zahl
 * aktiver Filter. Klick klappt die Felder (`children`, z. B. <select>) auf.
 */
export function SucheFilter({
  wert,
  beiAenderung,
  platzhalter = "Suchen",
  aktiveFilter = 0,
  children,
}: {
  wert: string;
  beiAenderung: (wert: string) => void;
  platzhalter?: string;
  aktiveFilter?: number;
  children?: ReactNode;
}) {
  const [offen, setOffen] = useState(false);
  const feldId = useId();
  const filterId = useId();

  return (
    <div className="suchzeile" role="search">
      <label htmlFor={feldId} className="nur-screenreader">
        {platzhalter}
      </label>
      <input
        id={feldId}
        type="search"
        className="eing"
        value={wert}
        placeholder={platzhalter}
        onChange={(e) => beiAenderung(e.target.value)}
      />
      {children ? (
        <button
          type="button"
          className="kn"
          aria-expanded={offen}
          aria-controls={filterId}
          onClick={() => setOffen(!offen)}
        >
          Filter{aktiveFilter > 0 ? ` (${aktiveFilter})` : ""}
        </button>
      ) : null}
      {children && offen ? (
        <div id={filterId} className="filter-felder">
          {children}
        </div>
      ) : null}
    </div>
  );
}
