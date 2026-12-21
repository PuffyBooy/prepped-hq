"use client";

import { useEffect } from "react";

/** Meldet den schlichten Service Worker an (nur Offline-Hinweis, public/sw.js). Im Entwicklungsmodus aus, damit nichts hängen bleibt. */
export function PwaRegistrierung() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ohne Service Worker läuft das HQ ganz normal, nur der Offline-Hinweis fehlt.
    });
  }, []);
  return null;
}
