/**
 * Beschreibungen für die Rechte-Seite: was steckt in einem Bereich, und was bedeuten „Lesen“ und „Voll“ dort.
 * Nur Anzeige, sie ändert keine Rechte. Entschieden wird weiter in lib/rechte-regeln.ts und am Server.
 */

export type BereichInfo = { name: string; teile: string; lesen: string; voll: string };

export const BEREICH_INFO: Record<string, BereichInfo> = {
  heute: { name: "Heute", teile: "Übersicht, Erste Schritte, Fristen und Termine heute", lesen: "Übersicht sehen", voll: "Hinweise wegklicken, Einstellungen der Übersicht" },
  chat: { name: "Chat", teile: "Kanäle, Aufgaben im Kanal (Direktnachrichten bleiben immer privat)", lesen: "Kanäle lesen, in denen die Person Mitglied ist", voll: "Schreiben, Kanäle anlegen, eigene Nachrichten löschen" },
  aufgaben: { name: "Aufgaben", teile: "Board, Aufgaben, Kommentare, Unteraufgaben", lesen: "Aufgaben ansehen", voll: "Anlegen, ändern, erledigen, löschen" },
  kalender: { name: "Kalender", teile: "Termine, Fristen im Kalender, Google-Kalender", lesen: "Termine ansehen", voll: "Termine anlegen, ändern, löschen" },
  social: { name: "Social Media", teile: "Ideen, Posts, Freigabe, Veröffentlichen über Buffer", lesen: "Posts und Plan ansehen", voll: "Posts schreiben, zur Freigabe geben, veröffentlichen" },
  marke: { name: "Marken-Ordner", teile: "Logos, Schriften, Vorlagen, Videos", lesen: "Dateien ansehen und laden", voll: "Hochladen, ändern, löschen" },
  postfach: { name: "Postfach", teile: "Gespräche, Antworten, Vorlagen, Adressen (nur Owner und Admin)", lesen: "Gespräche der eigenen Adressen lesen", voll: "Antworten, ordnen, Mails löschen; mit Admin-Rolle auch Adressen verwalten" },
  meldungen: { name: "Meldungen", teile: "Fehler, Feedback und Wünsche aus Prepped", lesen: "Meldungen ansehen", voll: "Bearbeiten, zuweisen" },
  schulen: { name: "Schulen", teile: "Schulanfragen und Schul-Übersicht", lesen: "Schulen ansehen", voll: "Status ändern, Notizen" },
  wissen: { name: "Wissen", teile: "Wissensseiten, Kommentare, Verlauf", lesen: "Seiten lesen", voll: "Schreiben, kommentieren (Löschen nur Owner und Admin)" },
  zahlen: { name: "Zahlen", teile: "Kennzahlen aus Prepped, PostHog, Kosten", lesen: "Zahlen ansehen", voll: "Grenzen und Ansichten ändern" },
  server: { name: "Server & Status", teile: "Fehler (Sentry), Server, Status", lesen: "Status ansehen", voll: "Fehler bearbeiten, Aufgaben daraus machen" },
  ki: { name: "KI verbinden", teile: "Claude und ChatGPT anbinden, Automatik, Protokoll", lesen: "Seite sehen", voll: "Eigenes Claude verbinden und einstellen" },
  bericht: { name: "Wochenbericht", teile: "Bericht jeden Montag", lesen: "Bericht lesen", voll: "Bericht ergänzen" },
  roadmap: { name: "Roadmap & Wünsche", teile: "Roadmap, Wünsche aus Prepped", lesen: "Ansehen", voll: "Einträge ändern und ordnen" },
  umfragen: { name: "Umfragen", teile: "Umfragen und Antworten (nur Zusammenfassungen)", lesen: "Ergebnisse ansehen", voll: "Umfragen anlegen und ändern" },
  releases: { name: "Releases", teile: "Releases aus GitHub, Post-Vorschläge", lesen: "Ansehen", voll: "Im Social posten lassen" },
  foerderungen: { name: "Förderungen & Fristen", teile: "Anträge, Ideen, Fristen", lesen: "Ansehen", voll: "Anlegen, ändern, löschen" },
  nutzer: { name: "Prepped-Nutzer", teile: "Konten-Basisdaten aus Prepped (nie private Lerninhalte)", lesen: "Liste ansehen", voll: "Eingeschränkte Aktionen" },
  team: { name: "Team & Zugänge", teile: "Personen, Einladungen, Zugänge, Sitzungen, Protokoll", lesen: "Team ansehen", voll: "Einladen, Zugang entziehen, „Zugriff bis“ ändern (Rollen und Rechte ändert nur der Owner)" },
};
