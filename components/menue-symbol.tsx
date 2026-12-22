/** Kleine Linien-Symbole für das Menü (24er Raster, Strich 1,7). Eigene Zeichnung, keine Bibliothek. */
const PFADE: Record<string, string> = {
  haus: "M3 11l9-8 9 8M5 10v10h14V10",
  chat: "M4 5h16v11H9l-5 4z",
  haken: "M4 12l5 5L20 6",
  kalender: "M3 8a3 3 0 013-3h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3zM3 10h18M8 3v4M16 3v4",
  megafon: "M4 10v4h3l8 4V6L7 10zM18 9a4 4 0 010 6",
  ordner: "M3 7h7l2 2h9v10H3z",
  post: "M3 8a3 3 0 013-3h12a3 3 0 013 3v8a3 3 0 01-3 3H6a3 3 0 01-3-3zM3 8l9 6 9-6",
  flagge: "M5 21V4h11l-2 4 2 4H5",
  schule: "M3 10l9-6 9 6-9 6zM7 13v5c3 2 7 2 10 0v-5",
  buch: "M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z",
  balken: "M4 20V4M4 20h16M8 16v-4M13 16V8M18 16v-6",
  server: "M3 6a2 2 0 012-2h14a2 2 0 012 2v3a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 15a2 2 0 012-2h14a2 2 0 012 2v3a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  funke: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  blatt: "M6 3h9l4 4v14H6zM14 3v5h5",
  rakete: "M5 19l3-1 8-8a6 6 0 00-5-5l-8 8zM14 10h.01",
  umfrage: "M5 20V10M12 20V4M19 20v-7",
  paket: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  euro: "M17 6a6 6 0 100 12M5 10h8M5 14h8",
  leute: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-4 3-6 6-6s6 2 6 6M16 6a3 3 0 010 6M17 14c2.5 0 4 2 4 5",
  schluessel: "M8 19a4 4 0 100-8 4 4 0 000 8zM11 12l9-9M16 7l3 3",
};

export function MenueSymbol({ name }: { name: string }) {
  return (
    <svg className="menue-symbol" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PFADE[name] ?? PFADE.haus} />
    </svg>
  );
}
