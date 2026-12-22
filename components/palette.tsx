"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { SucheErgebnis } from "@/lib/suche";

type Zeile = { name: string; wo: string; href: string; art: "seite" | "person" | "wissen" | "post" };

/**
 * ⌘K-Palette „Suchen & springen“ (docs/SEITEN.md): Seiten und Personen, Pfeiltasten + Enter, „Nichts gefunden“ mit Tipp.
 * Gesucht wird am Server (/api/suche), der nur zeigt, was die Person sehen darf. Das Tastenkürzel hängt nur an dieser
 * Komponente, solange sie im Menü steht (kein globaler Handler an anderer Stelle). Escape schließt (natives <dialog>).
 */
export function Palette({ klein }: { klein: boolean }) {
  const router = useRouter();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const feld = useRef<HTMLInputElement>(null);
  const [offen, setOffen] = useState(false);
  const [eingabe, setEingabe] = useState("");
  const [zeilen, setZeilen] = useState<Zeile[]>([]);
  const [auswahl, setAuswahl] = useState(0);
  const [fehler, setFehler] = useState(false);
  const [laedt, setLaedt] = useState(false);

  // ⌘K / Strg+K öffnet
  useEffect(() => {
    function taste(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOffen(true);
        return;
      }
      // „/“ öffnet die Suche, aber nicht beim Tippen in einem Feld und nicht über einem anderen Dialog
      const el = document.activeElement as HTMLElement | null;
      const tippt = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !tippt && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setOffen(true);
      }
    }
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (offen && !el.open) {
      el.showModal();
      feld.current?.focus();
    }
    if (!offen && el.open) el.close();
  }, [offen]);

  // Suchen beim Tippen (kurz warten, alte Antworten verwerfen)
  useEffect(() => {
    if (!offen) return;
    let aktuell = true;
    const timer = setTimeout(async () => {
      setLaedt(true);
      try {
        const antwort = await fetch(`/api/suche?q=${encodeURIComponent(eingabe)}`, { cache: "no-store" });
        if (!antwort.ok) throw new Error(String(antwort.status));
        const daten = (await antwort.json()) as SucheErgebnis;
        if (!aktuell) return;
        setZeilen([...daten.seiten, ...daten.personen, ...(daten.inhalte ?? [])]);
        setAuswahl(0);
        setFehler(false);
      } catch {
        if (aktuell) setFehler(true);
      } finally {
        if (aktuell) setLaedt(false);
      }
    }, 120);
    return () => {
      aktuell = false;
      clearTimeout(timer);
    };
  }, [eingabe, offen]);

  function oeffnen(z: Zeile | undefined) {
    if (!z) return;
    setOffen(false);
    setEingabe("");
    router.push(z.href);
  }

  function taste(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      // Ein Suchfeld löscht bei Escape zuerst nur seinen Text und lässt den Dialog offen: Ein Druck soll schließen.
      e.preventDefault();
      setOffen(false);
      setEingabe("");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setAuswahl((a) => Math.min(a + 1, zeilen.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAuswahl((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      oeffnen(zeilen[auswahl]);
    }
  }

  return (
    <>
      <button type="button" className="menue-knopf such" onClick={() => setOffen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        {klein ? <span className="nur-screenreader">Suchen und springen</span> : (
          <>
            <span style={{ flex: 1 }}>Suchen &amp; springen</span>
            <span aria-hidden="true" style={{ fontSize: 11, color: "var(--mu)" }}>⌘K</span>
          </>
        )}
      </button>
      <dialog ref={dialog} className="dialog palette" aria-label="Suchen und springen" onClose={() => {
        // Das „close“-Ereignis kommt nachträglich. Wurde die Palette inzwischen schon wieder geöffnet (⌘K gleich
        // nach Escape), darf es sie nicht wieder zumachen.
        if (!dialog.current?.open) setOffen(false);
      }} onClick={(e) => { if (e.target === dialog.current) setOffen(false); }}>
        <div style={{ padding: 12, borderBottom: "1px solid var(--ln)" }}>
          <label className="nur-screenreader" htmlFor={`${id}-q`}>Suchbegriff</label>
          <input
            id={`${id}-q`}
            ref={feld}
            className="eing"
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-liste`}
            aria-activedescendant={zeilen[auswahl] ? `${id}-z${auswahl}` : undefined}
            placeholder="Seite, Person oder Wissen suchen …"
            value={eingabe}
            onChange={(e) => setEingabe(e.target.value)}
            onKeyDown={taste}
            autoComplete="off"
          />
        </div>
        <ul id={`${id}-liste`} role="listbox" aria-label="Treffer" style={{ listStyle: "none", margin: 0, padding: 6, overflowY: "auto", maxHeight: "50vh" }}>
          {zeilen.map((z, i) => (
            <li key={`${z.art}-${z.name}-${i}`} id={`${id}-z${i}`} role="option" aria-selected={i === auswahl} className="palette-zeile" data-aktiv={i === auswahl} onMouseEnter={() => setAuswahl(i)} onClick={() => oeffnen(z)}>
              <span style={{ flex: 1, fontWeight: 500 }}>{z.name}</span>
              <span className="nb">{z.wo}</span>
            </li>
          ))}
        </ul>
        {fehler ? (
          <div role="alert" className="fehler" style={{ padding: "12px 14px" }}>
            Die Suche hat gerade nicht geklappt. Bitte versuche es noch einmal.
          </div>
        ) : null}
        {!fehler && !laedt && zeilen.length === 0 ? (
          <div className="leer" style={{ padding: "18px 14px" }} role="status">
            <p>Nichts gefunden. Tipp: „team“, „mia“ oder „zahlen“.</p>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
