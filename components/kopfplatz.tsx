"use client";

import { useSyncExternalStore } from "react";

/** Platz für die Haupt-Aktion in der Kopfzeile (components/kopfzeile.tsx): `null`, solange die Seite noch nicht im Browser steht */
export function useKopfplatz(): HTMLElement | null {
  return useSyncExternalStore(
    () => () => {},
    () => document.getElementById("kopf-aktion"),
    () => null,
  );
}
