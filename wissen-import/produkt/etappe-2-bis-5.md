---
titel: Wissen: Etappe 2 bis 5: Schulen, Admin-Zentrale, Upload, Teilen
bereich: produkt
---

# Etappe 2 bis 5 (1. bis 2.12.2026)

Alle vier Etappen liefen nur auf dem Hauptzweig (nicht auf der separaten Sacré-Coeur-Installation). Merge jeweils nach grünen Tests; mehrfach blockierte die Sicherheitssperre das Selbst-Mergen, dann gab die Freigabe der Gründer per Karte.

## Etappe 2: Schulen und Schulverzeichnis (PR #92, 1.12.)

- Wunsch: Schulen bringen Logo, Akzentfarbe und Namen ein, das Grunddesign (Checkliste) bleibt.
- Entscheidungen: Logo und Farbe nur für offizielle Schulen. Subdomain nur vorbereitet. Schule bei der Registrierung optional. Schwelle 30 ist nur ein Hinweis.
- Registrieren geht auch ganz ohne Code (Admin-Schalter `registrierung_offen`, Vorgabe an). Die öffentliche ID ist eine feste Nummer.
- Quelle des Schulverzeichnisses: Statistik Austria (OGDEXT_SCHULSRV_1), Lizenz CC BY 4.0, Namensnennung ist Pflicht. Nach dem Merge im Admin unter Schulen das Verzeichnis aktualisieren.
- Migration 0046_schulen, Tests p76 bis p79.
- Offen: Zeilenschutz (RLS) für Klasse und Kurs nach `schule_id`.

## Etappe 3c: Admin-Zentrale (PR #97, 2.12.)

- Migration 0048_admin_zentrale: Tester-Markierung, `funktion_schalter` (aus, tester, schule, alle), Feedback, Protokoll mit Schule und Ziel.
- `lib/schalter.ts` ist die Registry für Funktionsschalter. Neue Funktionen dort eintragen und mit `schalterAn()` abfragen. Der Feedback-Knopf steht standardmäßig auf Tester.
- Neues Admin-Menü: Übersicht, Schulen, Personen (mit Tester und Schalter), Pläne, Postfach (mit Feedback), KI, Inhalte, Medien, Server, System. Die Ordner der Medienablage sind virtuell (Fach, Schule, Person).

## Etappe 4: Schüler-Upload in Gruppen (PR #103, 2.12.)

- Freigabe durch die hochladende Person. Bei Unsicherheit wird gebaut und es entsteht eine Meldung.
- Vorprüfung mit einem kleinen KI-Modell, Hinweis „Von KI erstellt“ und „Fehler melden“. Meldungen im Admin unter Postfach, Meldungen. Gruppen-Admins sehen Meldungen vorerst nicht.
- Alter: Ja/Nein-Frage „mindestens 14?“ statt Geburtsdatum. Unter 14 ohne Eltern-OK ist nur die KI gesperrt, Eltern bestätigen per Mail-Link.
- Schalter `schueler_upload`, `fehler_melden`, `eltern_zustimmung`. Migration 0050_schueler_weg. Schüler-Stapel legen keine neuen Fächer an.
- Offen: Feld „eltern_abgelehnt_am“, Datenschutz- und Hilfetexte um Eltern-Felder ergänzen, Schülerbudget zählt bei Gruppen-Stapeln nicht.

## Etappe 5: Teilen, Kalender, Challenges (PR #106, 2.12.)

Teile: Teilen mit Parallelgruppen und Jahrgang, Prüfungskalender, „Wer lernt was“, Challenges, Einladungslinks, Gruppen-Pass, Baukasten für Schüler:innen. Migration 0052_etappe5, Tests p93 bis p97.

Empfehlungen, die gelten (nicht beantwortet, daher übernommen):
- Parallel bedeutet gleiche Schule und Stufe, Freigabe pro Thema durch Gruppen-Admins, nur lesen. Vererben per Link ist eine Kopie ohne Mitglieder.
- „Wer lernt was“ ist an, im Konto abschaltbar, zeigt nur Thema und 7 Tage.
- Challenge-Rangliste nur für Teilnehmer, keine Preise.
- Gruppen-Pass: Plus für alle ab einer Mitgliederzahl mit bestätigter Mail (Einstellung `gruppen_pass_ab`).
- Einladungslink ohne Belohnung. Die Adresse /e ist reserviert.

Offen: Lernplan-Häkchen nur im Browser, keine Challenge-Mitteilung, Parallel-Themen nicht als Challenge wählbar.

Test-Fallen: Personen-IDs in Tests nur mit Buchstaben, Ziffern, Unterstrich und Bindestrich. Das Baukasten-Werkzeug lädt eine Schrift von außen, die die Sicherheitsregel blockt (selten Fehlermeldung „Event“).

Weiter mit [[Wissen: Etappe 6: Marke, Startseite und Mitgliedschaft]] und [[Wissen: CI, Testzweige und Dependabot]].
