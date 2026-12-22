/**
 * Menü-Aufbau nach docs/SEITEN.md (3 Gruppen). „Plan & Architektur“ und „Review-Modus“ aus dem Entwurf
 * kommen nicht in die App. Welche Punkte jemand sieht, bestimmt lib/rechte.ts (Punkte ohne Recht werden nicht
 * angezeigt); die Seite dahinter prüft das Recht trotzdem selbst am Server.
 *
 * `bereit` = Seite existiert schon. Alle anderen Punkte führen auf eine Platzhalter-Seite („Kommt in Etappe N“),
 * die ebenfalls das Recht prüft (app/(hq)/[bereich]/page.tsx).
 */

export type MenuePunkt = {
  /** gleich dem Bereich in der Rechte-Matrix (docs/ARCHITEKTUR.md) */
  bereich: string;
  name: string;
  href: string;
  bereit: boolean;
  /** in welcher Etappe die Seite gebaut wird (docs/PLAN.md) */
  etappe: number;
  /** Symbol im Menü (components/menue-symbol.tsx) */
  symbol: string;
};

export type MenueGruppe = {
  name: string;
  punkte: MenuePunkt[];
};

const SYMBOLE: Record<string, string> = {
  heute: "haus", chat: "chat", aufgaben: "haken", kalender: "kalender", social: "megafon", marke: "ordner", postfach: "post",
  meldungen: "flagge", schulen: "schule", wissen: "buch", zahlen: "balken", server: "server", ki: "funke", bericht: "blatt",
  roadmap: "rakete", umfragen: "umfrage", releases: "paket", foerderungen: "euro", nutzer: "leute", team: "schluessel",
};

const p = (bereich: string, name: string, etappe: number, bereit = false): MenuePunkt => ({
  bereich,
  name,
  href: `/${bereich === "heute" ? "" : bereich}`,
  bereit,
  etappe,
  symbol: SYMBOLE[bereich] ?? "haus",
});

export const MENUE: MenueGruppe[] = [
  {
    name: "Arbeiten",
    punkte: [p("heute", "Heute", 2, true), p("chat", "Chat", 3, true), p("aufgaben", "Aufgaben", 4, true), p("kalender", "Kalender", 5, true)],
  },
  {
    name: "Bereiche",
    punkte: [
      p("social", "Social Media", 9, true),
      p("marke", "Marken-Ordner", 9, true),
      p("postfach", "Postfach", 7, true),
      p("meldungen", "Meldungen", 8, true),
      p("schulen", "Schulen", 8, true),
      p("wissen", "Wissen", 9, true),
    ],
  },
  {
    name: "Firma",
    punkte: [
      p("zahlen", "Zahlen", 6, true),
      p("server", "Server & Status", 6, true),
      p("ki", "KI verbinden", 11, true),
      p("bericht", "Wochenbericht", 10, true),
      p("roadmap", "Roadmap & Wünsche", 8, true),
      p("umfragen", "Umfragen", 8, true),
      p("releases", "Releases", 10, true),
      p("foerderungen", "Förderungen & Fristen", 5, true),
      p("nutzer", "Prepped-Nutzer", 6, true),
      p("team", "Team & Zugänge", 1, true),
    ],
  },
];

export const ALLE_PUNKTE: MenuePunkt[] = MENUE.flatMap((g) => g.punkte);

export const punktVon = (bereich: string): MenuePunkt | undefined => ALLE_PUNKTE.find((x) => x.bereich === bereich);
