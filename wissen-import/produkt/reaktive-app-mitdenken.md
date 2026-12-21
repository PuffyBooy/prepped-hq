---
titel: Reaktive App: Mitdenken-Funktionen
bereich: produkt
---

# Reaktive App: Mitdenken-Funktionen

Idee-Runde vom 8.12.2026 unter dem Motto „Die App arbeitet mit dir“: Prepped soll beim Lernen Rückmeldung geben, Tipps im richtigen Moment zeigen und sich an Vergangenes erinnern. Die 14 Ideen stehen im Planungsdokument `plaene/reaktive-app-ideen.md` (Projektdateien) und sind bewusst nicht doppelt zu den Wow-Ideen, den Mikro-Umfragen und dem Seitenchat.

## Top 3 der Empfehlung

1. **Tipp im richtigen Moment:** vorhandene Tipps aktiv anbieten, etwa nach ca. 60 Sekunden Stillstand oder zwei falschen Antworten.
2. **„Warum falsch?“:** erst Fehlerregeln ohne KI, sonst eine KI-Erklärung in zwei Sätzen.
5. **Heute weiß, was gestern war:** die Startseite „Heute“ knüpft an den Vortag an.

## Befund im Code (8.12.)

- Übungsblöcke zeigen richtig/falsch erst nach „Prüfen“ (Ausnahme: Fehler finden).
- Das Fehlerheft hatte keine Wiederholungslogik; Vokabeln haben sie bereits (`lib/sprachen-speicher.ts`).

## Entscheidungen und Bau

- 8.12.: Ausgewählt wurden die Ideen 1, 2, 4, 10 und 11. Gebaut in PR #131 (gemergt 9.12.), Schalter `mitdenken`, Code in `components/mitdenken/`, `lib/fehler-diagnose.ts`, `lib/formel-vorschau.ts`, `lib/sofort-suche.ts`, API `/api/sofort-suche`. Der Tutor nimmt `?frage=` entgegen.
- 14.12.: Ideen 3, 5 bis 9 und 12 bis 14 folgten in PR #159, jeweils mit eigenem Schalter (Interaktiv-Ausbau, siehe Überblick).

## Lehren

- Testnummern kollidieren zwischen parallelen PRs häufig (hier p135 bis p137 statt p132 bis p134). Vor dem Merge prüfen.

## Offene Punkte

- Die übrigen Ideen aus der Liste wurden von Alex noch nicht entschieden.

Siehe auch [[Wow-Momente und Bewegung]] und [[Feature-Schalter und Notfall-Aus]].
