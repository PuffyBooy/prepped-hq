/** Vorlagen für die Einrichtung neuer Personen (nur Text, ohne Datenbank, damit man sie testen kann). */

export const EINRICHTUNG_VORLAGEN = ["texte"] as const;
export type EinrichtungVorlage = (typeof EINRICHTUNG_VORLAGEN)[number];
export const istVorlage = (v: string): v is EinrichtungVorlage => (EINRICHTUNG_VORLAGEN as readonly string[]).includes(v);

export const VORLAGE_NAME: Record<EinrichtungVorlage, string> = { texte: "Texte auf Prepped überarbeiten" };

/** Der fertige Auftrag, den die Person in ihr Claude kopiert (das Claude muss Zugriff auf das Repository und den HQ-Connector haben). */
export function textePrompt(repo: string): string {
  return [
    `Du hilfst mir, die Texte der Lernplattform Prepped (Repository ${repo}) natürlicher zu machen.`,
    "",
    "1. Lies zuerst PREPPED_WRITING_GUIDELINES.md im Repository. Das sind die Regeln für Ton und Wortwahl, nach denen du alles beurteilst.",
    "2. Geh die Texte der App Bereich für Bereich durch (Startseite, Anmeldung, Lernseiten, Konto, Hilfe, Preise, Mails). Markiere alles, was nach Übersetzung, Werbesprache oder KI klingt, zu lang ist oder Schüler:innen nicht so ansprechen würde.",
    "3. Überarbeite diese Stellen auf Deutsch (Österreich). Gendern mit Doppelpunkt. Keine neuen Versprechen, keine erfundenen Zahlen, keine Änderung an der Bedeutung.",
    "4. Ändere NUR Texte. Keine Logik, keine Namen von Variablen, Funktionen oder Routen, keine Datenbank.",
    "5. Mach pro Bereich einen eigenen, kleinen Pull Request auf einem eigenen Branch (z. B. texte/startseite). Schreib in die Beschreibung eine Tabelle Vorher / Nachher und einen Satz, warum.",
    "6. Mergen darf nur Alex. Du öffnest die Pull Requests und sagst mir, welche fertig zum Ansehen sind.",
    "",
    "Wenn du bei einem Text unsicher bist, ob er rechtlich oder fachlich stimmt (Preise, Datenschutz, Lerninhalte), lass ihn stehen und schreib eine Frage in den Pull Request.",
  ].join("\n");
}

export function texteAufgabe(repo: string, name: string): { titel: string; beschreibung: string } {
  return {
    titel: VORLAGE_NAME.texte,
    beschreibung: [
      `Willkommen, ${name}. Deine erste Aufgabe: Texte auf Prepped lesen und alles überarbeiten, was unnatürlich klingt.`,
      "",
      "So richtest du es ein (einmal, ca. 10 Minuten):",
      `1. GitHub: Du bekommst eine Einladung ins Repository ${repo} per Mail von GitHub. Bitte annehmen.`,
      "2. HQ mit deinem Claude verbinden: im HQ links „KI verbinden“ öffnen und die Schritte dort befolgen.",
      "3. Den Auftrag unten in dein Claude kopieren und loslegen.",
      "",
      "So läuft es danach: Du arbeitest in kleinen Pull Requests. Alex schaut jeden an und gibt ihn frei. Du musst nichts selbst mergen.",
      "",
      "Auftrag für dein Claude:",
      "",
      textePrompt(repo),
    ].join("\n"),
  };
}
