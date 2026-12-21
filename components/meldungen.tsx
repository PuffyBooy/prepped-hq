"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Zentrale Meldungs-Leiste (entwurf „Bedienregeln“, Regel 2: Jede Aktion antwortet).
 * - `meldung({ text, art, rueckgaengig })` zeigt unten rechts eine Meldung. Erfolg verschwindet nach ca. 6 s,
 *   mit „Rückgängig“ nach 9 s, Fehler bleiben länger (10 s). Beim Darüberfahren oder Fokussieren pausiert der Ablauf.
 * - Erfolg ist `role="status"` (höflich), Fehler `role="alert"`.
 * - „Rückgängig“ ruft nur die übergebene Funktion auf. Das Recht prüft weiter der Server in der jeweiligen Server-Action.
 */

export type MeldungEingabe = {
  text: string;
  art?: "ok" | "fehler";
  rueckgaengig?: () => Promise<{ ok: boolean; fehler?: string }>;
};

type Eintrag = { id: number; text: string; art: "ok" | "fehler"; rueckgaengig?: MeldungEingabe["rueckgaengig"] };

type Kontext = { meldung: (m: MeldungEingabe) => void };

const Meldungen = createContext<Kontext>({ meldung: () => {} });

/** Gibt `meldung(...)` zurück. Ohne Anbieter (z. B. in Tests) passiert nichts. */
export function useMeldung(): (m: MeldungEingabe) => void {
  return useContext(Meldungen).meldung;
}

const DAUER = { ok: 6000, okMitRueck: 9000, fehler: 10000 } as const;
const MAX = 3;

export function MeldungenAnbieter({ children }: { children: ReactNode }) {
  const [liste, setListe] = useState<Eintrag[]>([]);
  const zaehler = useRef(0);

  const entfernen = useCallback((id: number) => setListe((alt) => alt.filter((e) => e.id !== id)), []);
  const meldung = useCallback((m: MeldungEingabe) => {
    const eintrag: Eintrag = { id: ++zaehler.current, text: m.text, art: m.art ?? "ok", rueckgaengig: m.rueckgaengig };
    setListe((alt) => [...alt, eintrag].slice(-MAX));
  }, []);

  const wert = useMemo(() => ({ meldung }), [meldung]);

  // Als Popover liegt die Leiste in der obersten Ebene des Browsers: Sie bleibt auch über offenen Dialogen und Seitenpanels sichtbar
  // (modale <dialog> liegen sonst darüber). Bei jeder neuen Meldung erneut öffnen, damit sie über einem inzwischen geöffneten Dialog liegt.
  const behaelter = useRef<HTMLDivElement>(null);
  const letzteId = liste.length > 0 ? liste[liste.length - 1]!.id : 0;
  useEffect(() => {
    const el = behaelter.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (el.matches(":popover-open")) el.hidePopover();
      if (letzteId > 0) el.showPopover();
    } catch { /* ältere Browser: normale Leiste ohne Top-Layer */ }
  }, [letzteId]);

  return (
    <Meldungen.Provider value={wert}>
      {children}
      <div ref={behaelter} popover="manual" className="meldungen" role="region" aria-label="Meldungen" aria-live="polite">
        {liste.map((e) => (
          <MeldungZeile key={e.id} e={e} beiEnde={entfernen} meldung={meldung} />
        ))}
      </div>
    </Meldungen.Provider>
  );
}

function MeldungZeile({ e, beiEnde, meldung }: { e: Eintrag; beiEnde: (id: number) => void; meldung: (m: MeldungEingabe) => void }) {
  const [laeuft, setLaeuft] = useState(false);
  const [pausiert, setPausiert] = useState(false);
  const dauer = e.art === "fehler" ? DAUER.fehler : e.rueckgaengig ? DAUER.okMitRueck : DAUER.ok;

  // Ablauf neu starten, sobald die Pause endet
  useEffect(() => {
    if (pausiert || laeuft) return;
    const t = setTimeout(() => beiEnde(e.id), dauer);
    return () => clearTimeout(t);
  }, [pausiert, laeuft, dauer, e.id, beiEnde]);

  async function zurueck() {
    if (!e.rueckgaengig || laeuft) return;
    setLaeuft(true);
    let r: { ok: boolean; fehler?: string };
    try {
      r = await e.rueckgaengig();
    } catch {
      r = { ok: false };
    }
    beiEnde(e.id);
    meldung(r.ok ? { text: "Zurückgesetzt." } : { text: r.fehler ?? "Rückgängig ging nicht.", art: "fehler" });
  }

  return (
    <div
      className="meldung-toast"
      data-art={e.art}
      role={e.art === "fehler" ? "alert" : "status"}
      onMouseEnter={() => setPausiert(true)}
      onMouseLeave={() => setPausiert(false)}
      onFocus={() => setPausiert(true)}
      onBlur={() => setPausiert(false)}
    >
      <span className="punkt" aria-hidden="true" />
      <span className="text">{e.text}</span>
      {e.rueckgaengig ? (
        <button type="button" className="aktion" disabled={laeuft} aria-busy={laeuft} onClick={() => void zurueck()}>
          {laeuft ? "Nimmt zurück …" : "Rückgängig"}
        </button>
      ) : null}
      <button type="button" className="zu" aria-label="Meldung schließen" onClick={() => beiEnde(e.id)}>
        ×
      </button>
    </div>
  );
}
