/** Vorlagen für die Einrichtung neuer Personen (nur Text, ohne Datenbank, damit man sie testen kann). */

export const EINRICHTUNG_VORLAGEN = ["texte", "design"] as const;
export type EinrichtungVorlage = (typeof EINRICHTUNG_VORLAGEN)[number];
export const istVorlage = (v: string): v is EinrichtungVorlage => (EINRICHTUNG_VORLAGEN as readonly string[]).includes(v);

/** In Titel und Text einer Vorlage ersetzen: {{name}} (Vorname der Person) und {{repo}} (z. B. PuffyBooy/Prepped) */
export const vorlageFuellen = (text: string, name: string, repo: string): string => text.replaceAll("{{name}}", name).replaceAll("{{repo}}", repo);

export const VORLAGE_NAME: Record<EinrichtungVorlage, string> = { texte: "Texte auf Prepped überarbeiten", design: "Design und Oberfläche von Prepped überarbeiten" };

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

/** Auftrag für Design und Oberfläche (UI), dazu Regeln aus dem Prepped-Repo */
export function designPrompt(repo: string): string {
  return [
    `Du hilfst mir, das Design und die Oberfläche der Lernplattform Prepped (Repository ${repo}) zu verbessern.`,
    "",
    "1. Lies zuerst AGENTS.md, docs/inhalt-design.md und die Bilder in docs/screenshots. AGENTS.md verlangt, vor Next.js-Code die Doku in node_modules/next/dist/docs/ zu lesen: Das gilt für dich.",
    "2. Halte dich an die Marke: Ink #111111, Papier #f2f2ec, Limette #c6f432 (Text darauf immer #111), Inter und Inter Tight, hell und dunkel. Nur die vorhandenen CSS-Variablen benutzen, keine neuen Farben, keine Verläufe, keine Emojis.",
    "3. Prüfe jede Änderung in hell und dunkel, am Handy (schmal) und per Tastatur. Kontrast mindestens 4,5:1, echte Buttons, Links und Labels.",
    "4. Mach vor dem Ändern Screenshots (Vorher) und danach (Nachher), jeweils hell, dunkel und Handy.",
    "5. Pro Seite oder Bereich ein eigener, kleiner Pull Request auf einem eigenen Branch (z. B. design/konto). Lege die Bilder (Vorher/Nachher) in die Beschreibung und schreib einen Satz, was besser wurde und warum.",
    "6. Ändere nur Aussehen und Bedienung. Keine Logik, keine Datenbank, keine Texte (die überarbeitet jemand anderes). Wenn etwas ohne Logikänderung nicht geht, lass es und schreib eine Frage in den Pull Request.",
    "7. Mergen darf nur Alex. Du öffnest die Pull Requests und sagst mir, welche fertig zum Ansehen sind.",
  ].join("\n");
}

export function designAufgabe(repo: string, name: string): { titel: string; beschreibung: string } {
  return {
    titel: VORLAGE_NAME.design,
    beschreibung: [
      `Willkommen, ${name}. Deine Aufgabe: Design und Oberfläche von Prepped Stück für Stück verbessern.`,
      "",
      "So richtest du es ein (einmal, ca. 10 Minuten):",
      `1. GitHub: Nimm die Einladung ins Repository ${repo} an (Mail von GitHub).`,
      "2. HQ mit deinem Claude verbinden: im HQ links „KI verbinden“ öffnen und die Schritte dort befolgen. Dann kann dein Claude diese Aufgabe und das Wissen im HQ selbst lesen.",
      "3. Den Auftrag unten in dein Claude (Claude Code im Repository) kopieren und loslegen.",
      "",
      "So läuft es danach: Kleine Pull Requests mit Vorher/Nachher-Bildern. Alex sieht sie im HQ unter Releases („Wartet auf deine Freigabe“), schaut sie an und gibt sie frei. Du musst nichts selbst mergen.",
      "",
      "Auftrag für dein Claude:",
      "",
      designPrompt(repo),
    ].join("\n"),
  };
}

/** Eingebaute Vorlagen mit Platzhaltern; eine Zeile in `einrichtung_vorlage` mit demselben Schlüssel ersetzt sie */
export const EINGEBAUTE_VORLAGEN: { schluessel: string; name: string; titel: string; beschreibung: string }[] = (["texte", "design"] as const).map((k) => {
  const a = (k === "texte" ? texteAufgabe : designAufgabe)("{{repo}}", "{{name}}");
  return { schluessel: k, name: VORLAGE_NAME[k], titel: a.titel, beschreibung: a.beschreibung };
});
