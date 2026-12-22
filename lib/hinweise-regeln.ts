/**
 * Hinweise und „Erste Schritte“ (Muster aus Prepped: SeitenHinweis, ErsteSchritte). Reine Regeln ohne Datenbank.
 * Gespeichert wird je Person eine Liste von IDs: `besucht:<seite>` (Seite wurde geöffnet), `hinweis:<seite>`
 * („Neu hier?“-Zeile erledigt oder weggeklickt) und `erste-schritte` (Karte ausgeblendet).
 */

export type HinweisSeite = "aufgaben" | "chat" | "kalender" | "postfach" | "social";

export const HINWEIS_SEITEN: HinweisSeite[] = ["aufgaben", "chat", "kalender", "postfach", "social"];

/** Kurz-Tour je Seite: ein Satz zur Zeile, 2 bis 3 Punkte im Fenster. Kein Pop-up, die Person entscheidet. */
export const HINWEIS_TEXTE: Record<HinweisSeite, { zeile: string; titel: string; punkte: string[] }> = {
  aufgaben: {
    zeile: "Neu bei Aufgaben? Kurz zeigen, wie das Board funktioniert.",
    titel: "So funktionieren Aufgaben",
    punkte: [
      "Oben tippst du eine Aufgabe in die Eingabezeile. Mit Enter ist sie angelegt.",
      "Karten ziehst du zwischen den Spalten. Ein Klick auf eine Karte öffnet rechts alle Einzelheiten.",
      "„Neu für dich“ zeigt, was dir zugewiesen wurde. Mit „Alle als gelesen“ räumst du es weg.",
    ],
  },
  chat: {
    zeile: "Neu im Chat? Kurz zeigen, wie Kanäle und Threads gehen.",
    titel: "So funktioniert der Chat",
    punkte: [
      "Links stehen die Kanäle. Mit dem Kanal-Browser trittst du weiteren bei.",
      "Zu einer Nachricht kannst du einen Thread öffnen oder sie „Als Aufgabe“ festhalten.",
      "Mit @Name holst du jemanden in die Unterhaltung. Die Person bekommt eine Meldung.",
    ],
  },
  kalender: {
    zeile: "Neu im Kalender? Kurz zeigen, wie Termine angelegt werden.",
    titel: "So funktioniert der Kalender",
    punkte: [
      "Mit „+ Neu“ legst du einen Termin an. Teammitglieder lädst du direkt dazu.",
      "Oben wechselst du zwischen Woche und Monat. Fristen und Förderungen erscheinen von selbst.",
    ],
  },
  postfach: {
    zeile: "Neu im Postfach? Kurz zeigen, wie Gespräche und Antworten gehen.",
    titel: "So funktioniert das Postfach",
    punkte: [
      "Jede Mail an eine Team-Adresse wird ein Gespräch. Du weist es jemandem zu und setzt den Stand.",
      "Antworten gehen erst raus, wenn du sie bestätigst.",
      "Aus einem Gespräch machst du mit einem Klick eine Aufgabe.",
    ],
  },
  social: {
    zeile: "Neu bei Social Media? Kurz zeigen, wie Posts geplant werden.",
    titel: "So funktioniert Social Media",
    punkte: [
      "Ein Post beginnt als Idee, wird Entwurf und geht erst nach Bestätigung durch einen Menschen raus.",
      "Das Social-Handbuch unter Wissen erklärt Stil, Formate und Videos.",
    ],
  },
};

export type SchrittArt = "zfa" | HinweisSeite;

export type Schritt = { id: string; titel: string; link: string; erledigt: boolean };

/** Die Schritte der Karte „Erste Schritte“. Nur Seiten, die die Person sehen darf; `bereiche` sind ihre sichtbaren Bereiche. */
export function ersteSchritte(opt: { hatZweitenFaktor: boolean; gesehen: ReadonlySet<string>; bereiche: readonly string[] }): Schritt[] {
  const s: Schritt[] = [{ id: "zfa", titel: "Zweiten Faktor einrichten (2FA oder Passkey)", link: "/konto", erledigt: opt.hatZweitenFaktor }];
  const seiten: { seite: HinweisSeite; bereich: string; titel: string }[] = [
    { seite: "chat", bereich: "chat", titel: "Den Chat ansehen" },
    { seite: "aufgaben", bereich: "aufgaben", titel: "Das Aufgaben-Board ansehen" },
    { seite: "kalender", bereich: "kalender", titel: "Den Kalender ansehen" },
  ];
  for (const x of seiten) {
    if (opt.bereiche.includes(x.bereich)) s.push({ id: x.seite, titel: x.titel, link: `/${x.seite}`, erledigt: opt.gesehen.has(`besucht:${x.seite}`) });
  }
  return s;
}

/** Nur diese IDs dürfen gespeichert werden (die Aktion nimmt nichts anderes an) */
export function gueltigeHinweisId(id: string): boolean {
  return id === "erste-schritte" || HINWEIS_SEITEN.some((s) => id === `besucht:${s}` || id === `hinweis:${s}`);
}
