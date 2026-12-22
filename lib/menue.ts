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

/**
 * Menü je nach Rolle: Jede Rolle sieht oben, was für sie wichtig ist; alles andere, wofür sie das Recht hat, steht
 * eingeklappt unter „Mehr“. Die RECHTE ändern sich dadurch nicht (die Seiten prüfen sie am Server selbst), es ist nur die
 * Anordnung. Owner, Admin und eigene Rollen behalten die drei Gruppen.
 */
const FOKUS: Record<string, string[]> = {
  social: ["social", "marke", "wissen", "ki"],
  entwicklung: ["meldungen", "server", "releases", "roadmap", "wissen"],
  support: ["postfach", "meldungen", "schulen", "nutzer", "wissen"],
};

export type MenueAnsicht = { gruppen: MenueGruppe[]; /** Gruppen, die ohne Klick eingeklappt starten */ zuStart: string[] };

export function menueFuerRolle(rolleSchluessel: string | null, sichtbar: readonly string[]): MenueAnsicht {
  const sehen = (g: MenueGruppe): MenueGruppe => ({ ...g, punkte: g.punkte.filter((x) => sichtbar.includes(x.bereich)) });
  const fokus = rolleSchluessel ? FOKUS[rolleSchluessel] : undefined;
  if (!fokus) return { gruppen: MENUE.map(sehen).filter((g) => g.punkte.length > 0), zuStart: ["Firma"] };

  const [erste, ...andere] = MENUE;
  if (!erste) return { gruppen: [], zuStart: [] };
  const arbeiten = sehen(erste);
  const rest = andere.flatMap((g) => g.punkte).filter((x) => sichtbar.includes(x.bereich));
  const wichtig = fokus.map((b) => rest.find((x) => x.bereich === b)).filter((x): x is MenuePunkt => x !== undefined);
  const mehr = rest.filter((x) => !wichtig.includes(x));
  const gruppen: MenueGruppe[] = [arbeiten, { name: "Für dich", punkte: wichtig }, { name: "Mehr", punkte: mehr }].filter((g) => g.punkte.length > 0);
  return { gruppen, zuStart: ["Mehr"] };
}
