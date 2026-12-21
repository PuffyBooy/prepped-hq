---
titel: KI-Tutor: Schaufenster, Werkzeuge und Websuche
bereich: produkt
---

# KI-Tutor: Schaufenster, Werkzeuge und Websuche

Der KI-Tutor ist der Hauptverkaufspunkt von Prepped. Am 29.11.2026 wollte Alex deutlich zeigen, was er kann.

## Schaufenster (29.11.)

- Entwurf A: dunkler Startseiten-Abschnitt nach dem Startbild mit 6 Modi und Beispielgesprächen.
- Entwurf B: Kacheln in der Tutor-Begrüßung, Beispiele im Fragefeld auf „Heute“, einmalige Sprechblase am Lernseiten-Knopf.
- Freigabe A und B am 29.11., PR #69 (Startseite und App-Hinweise) gemergt am Abend.
- Regel: Nur echte Fähigkeiten zeigen. Dazu gehören Tipps statt Lösungen, Foto prüfen, 5 Übungsfragen, mündlich prüfen (nur Text), „Erklär’s Mia“, nächste Prüfung, Videos mit Zeitstempel, Lehrer-Mitschriften, Latein-Übersetzung, Websuche, „Für den Lehrer merken“. Standardlimit: 20 Fragen pro Tag.

## Agentischer Tutor (PR #73, gemergt 30.11.)

Alex wollte einen Tutor „wie Claude“ mit Werkzeugen: Abgaben-Stand, Fehlerheft, Erstellen von Sets, Lernkarten und Zusammenfassungen, Abhaken nur nach Tippen, Zeichnen (Graphen mit Reglern, Skizzen, Diagramme; die KI beschreibt, Prepped zeichnet). Gewählte Zusatzideen: mündlich mit Stimme und Tutor kennt das Fehlerheft. Spracherkennung über ElevenLabs Scribe. Migration 0042 `tutor_werkzeuge`, Test p68. Die Einwilligung wurde neu eingeholt (Fassung 2026-11-29), Spracheingabe lässt sich im Admin unter KI schalten. Der Live-Test mit echtem Modell lag bei Alex.

## Websuche (3.12., PR #123)

Der Tutor sucht seitdem selbstständig im Internet, ein Knopf oder der Satz „such im Internet“ ist nicht mehr nötig. Höchstens 3 Suchen pro Frage. Neues Admin-Feld „Internet-Suchen pro Person und Tag“ (`websucheProTag`, Standard 10). Im selben PR: Die Tutor-Seite scrollt am Handy als ganze Seite, das Fragefeld klebt über der Unten-Leiste. Der Test-Mock sucht nur bei „P46SUCHE“.

## Bekannte Schwächen aus einem Testbericht (17.12.)

1. Der Tutor kündigt DOI-Links an, zeigt aber nur Blogs. Ziel: Links wirklich ausgeben, Primär- und Sekundärquellen trennen, keine ungeprüften Studienzahlen.
2. Der Tutor hat teils keinen Stoffzugriff (Fach ohne Inhalt). Er soll das ehrlich sagen und auf die Fachauswahl hinweisen.

Die Behebung lief ab 21.12. in einem eigenen Thread.

## Hinweise

- Lernkarten hatten anfangs keine Wiederholungslogik, obwohl die Startseite „Was sitzt, kommt seltener“ sagt.
- Konflikt mit dem SEO-PR #66: `export const FRAGEN` in `Landing.tsx`.

Siehe auch [[Reaktive App: Mitdenken-Funktionen]].
