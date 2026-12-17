"use client";

import { useRef } from "react";

export type TabEintrag = { id: string; name: string };

/**
 * Tab-Reihe (Regel 2: höchstens 5 Tabs, nur EINE Reihe). Pfeiltasten wechseln, wie im ARIA-Muster „Tabs“.
 * Die Seite zeigt den Inhalt des gewählten Tabs selbst (role="tabpanel", aria-labelledby="tab-<id>").
 */
export function Tabs({
  tabs,
  aktiv,
  beiWechsel,
  label,
}: {
  tabs: TabEintrag[];
  aktiv: string;
  beiWechsel: (id: string) => void;
  label: string;
}) {
  if (tabs.length > 5) {
    throw new Error("Tabs: höchstens 5 Tabs erlaubt (entwurf/UEBERSICHT.md, Regel 2).");
  }
  const knoepfe = useRef<Record<string, HTMLButtonElement | null>>({});

  function taste(e: React.KeyboardEvent, index: number) {
    let ziel = -1;
    if (e.key === "ArrowRight") ziel = (index + 1) % tabs.length;
    if (e.key === "ArrowLeft") ziel = (index - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") ziel = 0;
    if (e.key === "End") ziel = tabs.length - 1;
    const tab = tabs[ziel];
    if (tab) {
      e.preventDefault();
      beiWechsel(tab.id);
      knoepfe.current[tab.id]?.focus();
    }
  }

  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          ref={(el) => {
            knoepfe.current[tab.id] = el;
          }}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          className="tab"
          aria-selected={tab.id === aktiv}
          tabIndex={tab.id === aktiv ? 0 : -1}
          onClick={() => beiWechsel(tab.id)}
          onKeyDown={(e) => taste(e, i)}
        >
          {tab.name}
        </button>
      ))}
    </div>
  );
}
