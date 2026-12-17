/**
 * Menü-Aufbau nach docs/SEITEN.md (3 Gruppen). „Plan & Architektur“ und „Review-Modus“ aus dem Entwurf
 * kommen nicht in die App. Rechte (Punkte ohne Recht ausblenden) folgen in Etappe 1 über lib/rechte.ts.
 *
 * `bereit` = Seite existiert schon. Alle anderen Punkte werden als ausgegraut gezeigt, bis ihre Etappe gebaut ist.
 */

export type MenuePunkt = {
  /** gleich dem Bereich in der Rechte-Matrix (docs/ARCHITEKTUR.md) */
  bereich: string;
  name: string;
  href: string;
  bereit: boolean;
};

export type MenueGruppe = {
  name: string;
  punkte: MenuePunkt[];
};

const p = (bereich: string, name: string, bereit = false): MenuePunkt => ({
  bereich,
  name,
  href: `/${bereich === "heute" ? "" : bereich}`,
  bereit,
});

export const MENUE: MenueGruppe[] = [
  {
    name: "Arbeiten",
    punkte: [p("heute", "Heute", true), p("chat", "Chat"), p("aufgaben", "Aufgaben"), p("kalender", "Kalender")],
  },
  {
    name: "Bereiche",
    punkte: [
      p("social", "Social Media"),
      p("marke", "Marken-Ordner"),
      p("postfach", "Postfach"),
      p("meldungen", "Meldungen"),
      p("schulen", "Schulen"),
      p("wissen", "Wissen"),
    ],
  },
  {
    name: "Firma",
    punkte: [
      p("zahlen", "Zahlen"),
      p("server", "Server & Status"),
      p("ki", "KI verbinden"),
      p("bericht", "Wochenbericht"),
      p("roadmap", "Roadmap & Wünsche"),
      p("umfragen", "Umfragen"),
      p("releases", "Releases"),
      p("foerderungen", "Förderungen & Fristen"),
      p("nutzer", "Prepped-Nutzer"),
      p("team", "Team & Zugänge"),
    ],
  },
];
