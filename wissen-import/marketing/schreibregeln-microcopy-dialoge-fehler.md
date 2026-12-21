---
titel: Schreibregeln: Knöpfe, Dialoge, Fehler und Leerzustände
bereich: marketing
---
# Schreibregeln: Knöpfe, Dialoge, Fehler und Leerzustände

Zusammenfassung des Microcopy-Teils (Abschnitt 8) von `PREPPED_WRITING_GUIDELINES.md`. Grundsätze siehe „Schreibregeln für Texte“.

## Knöpfe

- Verb und Objekt, das passiert: „Lernseite öffnen“, „Thementest starten“, „Konto anlegen“. Allein „Weiter“ nur in klaren Schritt-Abläufen.
- Kein „Ja,“, kein „OK“, keine Antwort auf eine rhetorische Frage.
- Satzanfang-Stil, kein Punkt, keine Pfeile oder Emojis im Text.
- Ein Begriff pro Handlung, überall gleich. Haupt-Knopf öffentlich: „Gratis starten“.
- Gesperrte Plus-Funktionen als Textknopf mit Grund („Plus: Foto an den Tutor schicken“), nicht als graues Schloss.
- Eine Hauptaktion pro Fläche.

## Formulare

- Label ist ein Nomen ohne Fragezeichen („Schulform“).
- Der Platzhalter trägt nie Pflichtinformation; Regeln, die man beim Tippen braucht, stehen sichtbar unter dem Feld.
- „freiwillig“ steht am Label.
- Feldfehler nennen Feld und Lösung im Imperativ: „Gib deine E-Mail-Adresse ein.“ Keine englischen Browser-Meldungen.
- Wo eine Eingabe sichtbar wird, steht daneben, wer sie sieht.
- Ein Code-Feld für alle Codes (Schule, Klasse, Plus).

## Auswahlmenüs

Immer die eigene Auswahl-Komponente, kein natives `<select>`; sie muss mit Tastatur und Screenreader bedienbar sein. Platzhalter „{Objekt} wählen“, die Leer-Option ist eine echte Wahl in Klartext („Ohne Kurs“, „Alle Fächer“).

## Dialoge

Keine Systemdialoge (`confirm`, `alert`, `prompt`), nur Prepped-Dialoge:

- Titel nennt die Folge als Frage mit Verb und Objekt: „Lernstapel löschen?“ Nie „Wirklich …?“.
- Ein Satz, was verloren geht oder bleibt. Bei Unumkehrbarem: „Das lässt sich nicht rückgängig machen.“
- Knöpfe mit Verb aus dem Titel („Löschen“, „Verlassen“), Zweitknopf immer „Abbrechen“. Rot nur bei Datenverlust.
- Fokus startet auf „Abbrechen“, Esc schließt, nach dem Schließen springt der Fokus zum auslösenden Knopf zurück.
- Massenlöschung nennt die Zahl („Alle 23 Chats löschen?“).

## Fehlermeldungen

1. Was ist passiert, konkret („Die Seite konnte nicht gebaut werden.“).
2. Was ist mit meinen Daten und meinem Kontingent („Deine Fotos sind noch da.“).
3. Was jetzt, mit Knopf oder Weg („Lade die Seite neu und versuch es nochmal.“).
4. Kein Behördendeutsch, kein Schönfärben, keine Fehlernummer als Hauptinformation.
5. Standardsatz ohne genauere Info: „Das hat nicht geklappt. Versuch es nochmal.“
6. Login-Fehler bleiben bewusst unbestimmt: „Benutzername/E-Mail oder Passwort stimmt nicht.“

## Leer-, Lade- und Erfolgszustände

- **Leer:** ein Satz Zustand plus Handlung mit echtem Knopfnamen („Noch keine Fehler gesammelt.“). Kein Kommentar, kein „Gut so!“. Leere Karten lieber ausblenden.
- **Laden:** Verb im Verlauf mit Objekt und „ …“ mit Leerzeichen („Wird gespeichert …“). Dauer nur wenn gemessen („meist 20–60 Sekunden“). Sagen, ob man warten muss und wo das Ergebnis erscheint. Kein „Einen Moment …“.
- **Erfolg:** Ergebnis statt Wertung („8 von 10 richtig.“, „Selbst gelöst.“). Richtig/falsch beim Üben: „Richtig.“ / „Nicht ganz.“ Kein Lob für Selbstverständliches.

## Benachrichtigungen und Mails

- Eine Aussage pro Mail; Betreff, Vorschau, Titel und erster Absatz wiederholen nicht denselben Satz.
- Limit-Hinweise sagen, wann es wieder geht („Morgen wieder“, „Ab {datum} wieder“).
- Eltern-Mails siezen. Kauf- und Rücktrittszeilen sind Rechtstext.
- Kein „Folge uns“, kein Social-Block in App und Mails.

## Barrierefreiheit

- `aria-label`, `alt` und `title` werden nie gelöscht; jedes reine Icon hat ein `aria-label` mit vollem Text.
- Tooltips tragen nie Pflichtinformation (am Handy gibt es kein Hover).
- Pfeile sind Icons, keine Textzeichen. Zeichen in Tabellen haben einen Text für Screenreader.
- Keine Hervorhebung durch Großbuchstaben, Linktexte nennen das Ziel, nicht „hier“.

## Checkliste vor dem Veröffentlichen (Kurzform)

Braucht die Person den Text jetzt? Stimmt jede Aussage im Gratis-Plan und im Code? Keine verbotene Aussage? Begriffe wie im Glossar? Anrede einheitlich? Höchstens ein Gedankenstrich, kein Ausrufezeichen, kein Emoji? Knöpfe mit Verb? Fehler mit Ursache und nächstem Schritt? Platzhalter vollständig? Rechtstext berührt: nur zur Prüfung vorlegen.
