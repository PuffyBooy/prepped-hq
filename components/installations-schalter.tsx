"use client";

import { useState, useTransition } from "react";
import { installationWaehlenAktion } from "@/app/(hq)/installation-aktion";

/**
 * Ruhige Auswahl der Prepped-Installation (nur Text, aktive Installation fett mit Linie; kein Chip). Nach dem Wechsel lädt die Seite
 * neu, damit alle Zahlen und Listen wirklich zur gewählten Installation gehören. Alle Aktionen auf der Seite gehen an diese Installation.
 */
export function InstallationsSchalter({ liste, aktiv }: { liste: { kennung: string; name: string }[]; aktiv: string }) {
  const [laeuft, start] = useTransition();
  const [fehler, setFehler] = useState<string | null>(null);

  function waehlen(kennung: string) {
    if (kennung === aktiv) return;
    setFehler(null);
    start(async () => {
      const r = await installationWaehlenAktion({ kennung });
      if (r.ok) window.location.reload();
      else setFehler(r.fehler);
    });
  }

  return (
    <div className="inst-wahl" role="group" aria-label="Installation">
      <span className="inst-label">Installation</span>
      {liste.map((i) => (
        <button key={i.kennung} type="button" className="inst-knopf" aria-pressed={i.kennung === aktiv} disabled={laeuft} onClick={() => waehlen(i.kennung)}>
          {i.name}
        </button>
      ))}
      {fehler ? <span className="nb" role="alert">{fehler}</span> : null}
    </div>
  );
}
