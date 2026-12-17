"use client";

import { useSyncExternalStore } from "react";

type Theme = "hell" | "dunkel";

function lesen(): Theme {
  const gesetzt = document.documentElement.getAttribute("data-theme");
  if (gesetzt === "hell" || gesetzt === "dunkel") return gesetzt;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dunkel" : "hell";
}

function abonnieren(aufruf: () => void) {
  const beobachter = new MutationObserver(aufruf);
  beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const medium = window.matchMedia("(prefers-color-scheme: dark)");
  medium.addEventListener("change", aufruf);
  return () => {
    beobachter.disconnect();
    medium.removeEventListener("change", aufruf);
  };
}

/** Hell/Dunkel oben rechts. Standard folgt dem System, die Wahl wird im Browser gemerkt. */
export function ThemeUmschalter() {
  const theme = useSyncExternalStore(abonnieren, lesen, () => "hell" as Theme);
  const naechstes: Theme = theme === "dunkel" ? "hell" : "dunkel";

  function umschalten() {
    document.documentElement.setAttribute("data-theme", naechstes);
    try {
      localStorage.setItem("hq-theme", naechstes);
    } catch {
      // Speicher gesperrt: die Wahl gilt dann nur für diese Sitzung.
    }
  }

  return (
    <button type="button" className="kn" onClick={umschalten} aria-label={`Auf ${naechstes === "dunkel" ? "dunkel" : "hell"} umschalten`}>
      {theme === "dunkel" ? "Hell" : "Dunkel"}
    </button>
  );
}
