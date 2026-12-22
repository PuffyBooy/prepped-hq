"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** So lange höchstens zeigen (falls die Navigation abbricht und sich die Adresse nie ändert). */
const HOECHSTENS_MS = 10_000;

/** Interner Link, der eine andere Seite öffnet (kein neuer Tab, kein Download, nicht nur #Anker oder ?Filter). */
function seitenwechsel(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a[href]");
  if (!(a instanceof HTMLAnchorElement)) return false;
  if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.keinFortschritt !== undefined) return false;
  const ziel = new URL(a.href, location.href);
  return ziel.origin === location.origin && ziel.pathname !== location.pathname && !ziel.pathname.startsWith("/api/");
}

/**
 * Rückmeldung, solange nach einem Klick die nächste Seite lädt (Muster aus Prepped, components/nav/Unterwegs.tsx,
 * für das HQ übernommen). Die HQ-Seiten werden bei jeder Anfrage am Server gebaut; ohne Rückmeldung wirkt der Klick
 * wie ein Hänger. Balken oben, die alte Seite wird nach 120 ms leicht blass, der angetippte Link bleibt markiert.
 */
export function Unterwegs() {
  const pfad = usePathname();
  const [laedt, setLaedt] = useState<string | null>(null);
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const klick = (e: MouseEvent) => {
      if (!seitenwechsel(e)) return;
      (e.target as Element).closest("a[href]")?.setAttribute("data-unterwegs-ziel", "");
      setLaedt(location.pathname);
      if (uhr.current) clearTimeout(uhr.current);
      uhr.current = setTimeout(() => setLaedt(null), HOECHSTENS_MS);
    };
    const zurueck = () => setLaedt(null);
    document.addEventListener("click", klick);
    window.addEventListener("popstate", zurueck);
    window.addEventListener("pageshow", zurueck);
    return () => {
      document.removeEventListener("click", klick);
      window.removeEventListener("popstate", zurueck);
      window.removeEventListener("pageshow", zurueck);
      if (uhr.current) clearTimeout(uhr.current);
    };
  }, []);

  // Neue Seite ist da: zurücksetzen (abgeleiteter Zustand beim Rendern)
  if (laedt !== null && laedt !== pfad) setLaedt(null);
  const aktiv = laedt !== null && laedt === pfad;

  useEffect(() => {
    if (!aktiv) return;
    document.documentElement.setAttribute("data-unterwegs", "");
    return () => {
      document.documentElement.removeAttribute("data-unterwegs");
      document.querySelectorAll("[data-unterwegs-ziel]").forEach((el) => el.removeAttribute("data-unterwegs-ziel"));
    };
  }, [aktiv]);

  if (!aktiv) return null;
  return <div className="unterwegs" role="progressbar" aria-label="Seite lädt" />;
}
