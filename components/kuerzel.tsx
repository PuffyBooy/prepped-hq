"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { MENUE } from "@/lib/menue";

/** Zweiter Buchstabe nach „g“. Nur Seiten, die die Person im Menü sieht, werden gezählt. */
const SPRUNG: Record<string, string> = {
  h: "heute", c: "chat", a: "aufgaben", k: "kalender", s: "social", m: "marke", p: "postfach", e: "meldungen",
  u: "schulen", w: "wissen", z: "zahlen", v: "server", b: "bericht", r: "roadmap", f: "foerderungen", n: "nutzer", t: "team",
};

/** True, wenn gerade getippt wird (Feld, Auswahl, editierbarer Text) oder ein Dialog offen ist. */
function tippt(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return true;
  return document.querySelector("dialog[open]") !== null;
}

/**
 * Tastenkürzel wie in anderen Team-Werkzeugen: „g“ und dann ein Buchstabe springt zu einer Seite, „?“ zeigt die Hilfe,
 * „/“ öffnet die Suche (in components/palette.tsx). Nichts davon wirkt beim Tippen in Feldern oder bei offenem Dialog.
 */
export function Kuerzel({ sichtbar }: { sichtbar: string[] }) {
  const router = useRouter();
  const [hilfe, setHilfe] = useState(false);
  const wartet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const g = useRef(false);

  useEffect(() => {
    const aus = () => {
      g.current = false;
      if (wartet.current) clearTimeout(wartet.current);
    };
    function taste(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (tippt()) return aus();
      if (g.current) {
        const bereich = SPRUNG[e.key.toLowerCase()];
        aus();
        if (bereich && sichtbar.includes(bereich)) {
          e.preventDefault();
          router.push(bereich === "heute" ? "/" : `/${bereich}`);
        }
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setHilfe(true);
      } else if (e.key === "g") {
        g.current = true;
        wartet.current = setTimeout(aus, 1500);
      }
    }
    window.addEventListener("keydown", taste);
    return () => {
      window.removeEventListener("keydown", taste);
      aus();
    };
  }, [router, sichtbar]);

  const sprung = Object.entries(SPRUNG).flatMap(([taste, bereich]) => {
    const punkt = MENUE.flatMap((x) => x.punkte).find((x) => x.bereich === bereich);
    return punkt && sichtbar.includes(bereich) ? [{ taste, name: punkt.name }] : [];
  });

  return (
    <Dialog offen={hilfe} beiSchliessen={() => setHilfe(false)} titel="Tastenkürzel">
      <dl className="kuerzel-liste">
        <dt><kbd>Strg</kbd><kbd>K</kbd></dt><dd>Suchen und springen (Mac: ⌘K)</dd>
        <dt><kbd>/</kbd></dt><dd>Suche öffnen</dd>
        <dt><kbd>?</kbd></dt><dd>Diese Hilfe</dd>
        <dt><kbd>Esc</kbd></dt><dd>Fenster oder Panel schließen</dd>
      </dl>
      <h3 style={{ font: "700 13px var(--schrift-titel), sans-serif", margin: "16px 0 8px" }}>Zu einer Seite springen: erst G, dann</h3>
      <dl className="kuerzel-liste">
        {sprung.map((s) => (
          <div key={s.taste} style={{ display: "contents" }}>
            <dt><kbd>G</kbd><kbd>{s.taste.toUpperCase()}</kbd></dt>
            <dd>{s.name}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
