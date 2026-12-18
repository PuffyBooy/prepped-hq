"use client";

import { useEffect, useRef, useState } from "react";
import { REAKTIONEN } from "@/lib/chat-regeln";
import type { NachrichtDaten } from "@/lib/chat-typen";

/** Was eine Nachricht auslösen kann. `thread`, `anheften` und `loesen` fehlen dort, wo sie nicht passen (z. B. in Thread-Antworten). */
export type ZeilenAktionen = {
  reagieren: (n: NachrichtDaten, zeichen: string) => void;
  thread?: (n: NachrichtDaten) => void;
  speichern: (n: NachrichtDaten) => void;
  /** „Als Aufgabe“: fehlt, wenn die Person keine Aufgaben anlegen darf (Recht „Aufgaben“ voll, nicht extern) */
  alsAufgabe?: (n: NachrichtDaten) => void;
  anheften?: (n: NachrichtDaten) => void;
  loesen?: (n: NachrichtDaten) => void;
  /** gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat */
  bearbeiten: (n: NachrichtDaten, text: string) => Promise<string | null>;
  loeschen: (n: NachrichtDaten) => void;
};

/**
 * „…“-Menü an einer Nachricht (docs/SEITEN.md): Reaktion, Im Thread antworten, Speichern, Anheften, Kopieren,
 * Bearbeiten, Löschen (eigene; Owner und Admin dürfen jede löschen). Löschen fragt einmal nach. Escape und Klick daneben schließen.
 */
export function NachrichtMenue({
  n, eigene, moderator, darfSchreiben, istThread, aktionen, beiAendern,
}: {
  n: NachrichtDaten; eigene: boolean; moderator: boolean; darfSchreiben: boolean; istThread: boolean;
  aktionen: ZeilenAktionen; beiAendern: () => void;
}) {
  const [offen, setOffen] = useState(false);
  const [sicher, setSicher] = useState(false);
  const wurzel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOffen(false);
    };
    const klick = (e: MouseEvent) => {
      if (!wurzel.current?.contains(e.target as Node)) setOffen(false);
    };
    window.addEventListener("keydown", taste);
    window.addEventListener("mousedown", klick);
    return () => {
      window.removeEventListener("keydown", taste);
      window.removeEventListener("mousedown", klick);
    };
  }, [offen]);

  const tun = (f: () => void) => () => {
    setOffen(false);
    setSicher(false);
    f();
  };
  const punkt = (text: string, f: () => void) => (
    <button type="button" role="menuitem" className="kn" onClick={tun(f)}>{text}</button>
  );

  return (
    <div ref={wurzel} style={{ alignSelf: "flex-start", position: "relative" }}>
      <button type="button" className="kn" style={{ height: 26, padding: "0 8px" }} aria-haspopup="menu" aria-expanded={offen} aria-label={`Mehr zur Nachricht von ${n.autorName}`} onClick={() => setOffen(!offen)}>
        …
      </button>
      {offen ? (
        <div className="nachricht-menue" role="menu" aria-label="Nachricht">
          {darfSchreiben ? (
            <div className="reaktionen-zeile">
              {REAKTIONEN.map((z) => (
                <button key={z} type="button" role="menuitem" className="reaktion" onClick={tun(() => aktionen.reagieren(n, z))}>{z}</button>
              ))}
            </div>
          ) : null}
          {!istThread && aktionen.thread && darfSchreiben ? punkt("Im Thread antworten", () => aktionen.thread?.(n)) : null}
          {punkt(n.gespeichert ? "Nicht mehr speichern" : "Speichern", () => aktionen.speichern(n))}
          {!istThread && aktionen.anheften && darfSchreiben ? punkt(n.angeheftet ? "Nicht mehr anheften" : "Anheften", () => aktionen.anheften?.(n)) : null}
          {!istThread && aktionen.loesen && darfSchreiben && n.antworten > 0 ? punkt(n.geloest ? "Thread wieder öffnen" : "Thread lösen", () => aktionen.loesen?.(n)) : null}
          {n.text ? punkt("Kopieren", () => void navigator.clipboard?.writeText(n.text)) : null}
          {aktionen.alsAufgabe ? punkt("Als Aufgabe", () => aktionen.alsAufgabe?.(n)) : null}
          {eigene && darfSchreiben ? punkt("Bearbeiten", beiAendern) : null}
          {(eigene || moderator) && darfSchreiben ? (
            sicher ? (
              <button type="button" role="menuitem" className="kn voll" onClick={tun(() => aktionen.loeschen(n))}>Wirklich löschen</button>
            ) : (
              <button type="button" role="menuitem" className="kn" onClick={() => setSicher(true)}>Löschen</button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
