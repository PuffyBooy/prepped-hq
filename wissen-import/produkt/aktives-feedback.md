---
titel: Wissen: Aktives Feedback und Tutor-Seitenchat
bereich: produkt
---

# Aktives Feedback und Tutor-Seitenchat

Stand: PR #129 am 9.12.2026 gemergt, CI komplett grün.

## Worum es geht

Am 8.12.2026 wurde beschlossen, dass Prepped nicht nur einen Feedback-Knopf hat, sondern an passenden Stellen kurz fragt: „Wie war das?“ (In-App-Mikro-Umfragen).

## Konzept

Sieben Stellen für eine kurze Frage:

1. Übung fertig
2. Tutor-Antwort (Daumen hoch/runter)
3. Abgabe
4. Lernkarten bzw. Probeschularbeit
5. Lehrkraft: KI-Freigabe
6. Nach der Einführungs-Tour
7. Empfehlung nach 14 Tagen

Bremse: höchstens 1 Frage pro Tag und 3 pro Woche. Antworten mit Text landen zusätzlich im Feedback-Postfach. Auswertung im Admin unter Postfach, Umfragen.

Entscheidung: Beim Tutor gibt es nach Daumen hoch/runter eine freiwillige, überspringbare Nachfrage.

## Technik

- Funktionsschalter `umfragen`, Vorgabe „Tester“. Freischalten für alle ist eine offene Entscheidung des Gründers.
- Migration 0065_umfragen, Logik in `lib/umfragen.ts` (mit Stellen und Auswertung), Oberfläche in `components/umfrage/`.
- Admin-Seite `/admin/umfragen`: einzelne Stellen lassen sich an- und ausschalten (Einstellung `umfragen_stellen_aus`).
- Nutzer:innen können unter Konto, Benachrichtigungen „Keine kurzen Fragen mehr“ wählen.
- Auswertung „Schlechteste Übungen“ wird nach Fach gruppiert, weil Übungssets persönlich sind.

## Tutor-Seitenchat (im selben PR)

Auf Wunsch kam ein Seitenchat für den Tutor dazu (`components/TutorSeitenchat.tsx`). Er erscheint auf der Lernseite, der Fach-Übersicht, unter /uebungen, im Set und im Probe-Ergebnis. „Erklär's mir“ öffnet den Seitenchat. „Groß öffnen“ wird ab 6 Nachrichten oder bei großen Karten angeboten, nie automatisch.

## Offen

- Verdacht auf Altfehler: „Neu“ im Tutor könnte die Adresse auf / setzen. Nicht geprüft.
- Entscheidung, ob `umfragen` für alle freigeschaltet wird.

Verwandt: [[Wissen: Bessere Erklärungen auf der Lernseite]], [[Wissen: Anfängerfreundliche App]].
