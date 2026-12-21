---
titel: Wissen: Bessere Erklärungen auf der Lernseite
bereich: produkt
---

# Bessere Erklärungen auf der Lernseite

Stand: PR #171 am 16.12.2026 (zusammen mit dem Mega-PR #170) in main gemergt.

## Anlass

Am 15.12.2026 kam ein Impuls aus dem Umfeld: Ein Freund ließ Matura-Stoff generieren und übte Schritt für Schritt. Daraus entstanden zehn Ideen. Gewählt wurden: Tafel-Modus, Ratgeber-Karten unten, „unklar markieren“ und der Knopf „ganzes Beispiel erklären“. Die Seite darf dabei nicht überladen wirken, Doppeltes fliegt raus.

## Funktionen (alle Schalter auf „Tester“, im Mega-PR auf „fertig“)

- `tafel_modus`: Tafel-Ansicht (`components/seite/Tafel.tsx`, `lib/tafel.ts`, Test p211).
- `ganzes_beispiel`: ganzes Beispiel erklären (`app/ganzes-beispiel-aktion.ts`, Bremse 10 Aufrufe je 5 Minuten, Test p212).
- `unklar_markieren`: ersetzt „Erklär's mir anders“. Tabelle `unklar_markierung` (Migration 0080, mit Zeilenschutz), Abzeichen im Baukasten, Test p213.
- `ratgeber_karten`: passende Ratgeber-Karten unten (`lib/ratgeber/passend.ts`, Test p214).
- `seite_ruhiger`: ruhigere Seite. Die Übungsleiste rechts am Desktop und die Tutor-Karte entfallen, der Chip „Abschnitte“ ebenfalls.

Handy (bis 560 px): Das Fach erscheint nur als Zurück-Pfeil, der Themen-Link ist ausgeblendet (`components/seite/tafel.css`).

## Ablauf

Vier Subagents. Die CI war am 15.12. um 23 Uhr komplett grün. Der PR wird nicht einzeln gemergt, sondern über den Mega-PR #170; Nachträge am Zweig meldet man dem Mega-PR-Thread.

## Offen

Satz in der Datenschutzerklärung zu `unklar_markierung`. Journal prüfen, falls PR #166 (Migration 0079) zuerst gemergt wird.

Verwandt: [[Wissen: Baukasten zeichnet selbst und freie Webbilder]], [[Wissen: Aktives Feedback und Tutor-Seitenchat]].
