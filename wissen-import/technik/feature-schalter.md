---
titel: Feature-Schalter und Notfall-Aus
bereich: technik
---

# Feature-Schalter und Notfall-Aus

Prepped steuert Funktionen über Schalter im Admin. Stufen: `aus`, `tester`, `schule`, `alle`, `fertig`. „fertig“ heißt für alle ohne Beta-Abzeichen (`components/SchalterBeta.tsx`, `istBeta()`).

## Aufbau (PR #107, gemergt 2.12.2026)

- Alex gab am 2.12. das OK, Funktionen dauerhaft freizugeben, zurückzunehmen und alle alten Funktionen ebenfalls als Schalter anzulegen (Notfall-Aus).
- 20 alte Funktionen sind in `SCHALTER` mit Vorgabe `fertig` und Gruppe (lernen, ki, gruppen, unterricht, schule, sonstiges) eingetragen. Neue Etappen-Schalter haben die Gruppe „neu“.
- Sperren: `lib/funktion-pflicht.ts` (`funktionPflicht` in Aktionen, `NurWennAn` in `layout.tsx`), `lib/funktion-pfade.ts` (Menülinks), `aktiveFunktionen()` in `app/layout.tsx`.
- Nie hinter Schaltern: Login, Registrieren, Passwort, Konto, Admin, Rechtliches, Hilfe, Eltern, Einladungen.
- Verlauf im Protokoll (Bereich `schalter`, `ziel_id` = Schlüssel).
- Neue Funktion: Eintrag in `SCHALTER` plus `funktionPflicht` und `SchalterBeta`.

## Freigabewellen

- **13.12. (Sammel-PR #149, gemergt 14.12. 07:41):** Alle Schalter dauerhaft für alle außer Google- und Apple-Anmeldung. 26 Vorgaben von tester auf fertig, Migration 0068 hebt gespeicherte Werte auf fertig (aus bleibt). Der Sammel-PR enthielt auch Bezahlen (#150, Migration 0069), Baukasten (#151, 0070) und Recht (#152, 0071/0072).
- **15.12. (PR #166):** 33 Dezember-Schalter auf fertig, Migration 0079. Es blieben: `bezahlen` aus, `google_login` Tester, `apple_login` aus.
- **15.12./16.12. (Mega-PR #170, gemergt 16.12. 08:59):** enthält #165 bis #169, #171, #172; Migrationen 0079 bis 0083. Grundregel von Alex: Alles außer Bezahlen gleich auf „fertig“.

## Kinderschutz-Regel

Schüler:innen ohne `mind14 = true` zählen überall wie unter 14 (null zählt wie unter 14). Das Einladungsprogramm ist für sie aus (`UNTER14_AUS` in `lib/schalter.ts`), `/eingeladen` zeigt weder Vorname noch Avatar, Feedback ohne Bild, `klasse_teilen` bleibt aus.

## Tests

- E2E-Grunddaten (`tests/e2e/basis/daten.sql`) setzen die freigegebenen Schalter auf `tester`, damit alte Tests unverändert laufen. Neue Schalter beim Freigeben dort eintragen. Tests sollen auf `tester` upserten statt die Zeile zu löschen.
- p190 hat früher Seiten aus dem Inhalte-Ordner gelöscht, jetzt nur neu gebaute.
- Bei umnummerierten Tests auch Mock-Texte (`tests/e2e/mock.js`) umbenennen.
- Neue Seiten in `app/` in `EIGENE_ADRESSEN` (`lib/sacre-coeur.ts`) eintragen (p69).

## Betrieb nach Sammel-Merges

Der Auto-Update aktualisiert `~/eingang` (Caddyfile, Compose) nicht. Von Hand aus `~/Prepped/eingang/` kopieren (nicht aus `~/Prepped/`, das ist die App-Compose) und `up -d` ausführen. Die Weiche-Datei `/weiche-ziel/ziel` einmal neu aus der Vorlage schreiben und Caddy neu laden, je Installation.

## Offen

Die Startseite zeigte anfangs noch Links zu abgeschalteten Funktionen. Vor „Bezahlen live“: Doppel-Abo, Minderjährige als Zahlende, Datenexport der Zahlungsdaten.

Siehe [[Sacré Coeur: Umzug auf den main-Code]].
