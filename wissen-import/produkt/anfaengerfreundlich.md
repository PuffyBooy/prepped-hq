---
titel: Wissen: Anfängerfreundliche App
bereich: produkt
---

# Anfängerfreundliche App

Stand: PR #125 am 3.12.2026 gemergt. Fertig.

## Anlass

Am 3.12.2026 kam die Rückmeldung, die App sei gut, aber nicht anfängerfreundlich: Der Baukasten sei nicht sofort verständlich, und leere Bereiche bieten nur ein „Du hast noch nichts – erstell dein erstes …“.

Vorgehen: zuerst Designvorschläge mit Vorher/Nachher-Bildern im echten Design, gebaut wurde erst nach ausdrücklichem OK.

## Kernfunde

- `/baukasten` lieferte 404. Der Menüpunkt „Baukasten“ führte zu „Mein Stoff“ unter /unterricht/stoff.
- Eine leere Seite öffnete den alten Editor, und der Editor startete leer im Profi-Modus.
- „Heute“ hatte keine „Erste Schritte“.
- `/uebungen/neu` war eine Sackgasse.
- Der Leerzustand hatte nur einen Geist-Knopf (kein Hauptknopf).

## Entscheidungen

Empfehlung, vom Gründer mit „passt, gute Ideen“ bestätigt:

- Baukasten-Startpanel mit nur einem Namen.
- Heute-Checklisten „Erste Schritte“, Variante A, für Schüler:innen und Lehrkräfte.
- Leerzustand mit limettenfarbenem Hauptknopf.
- Neu: Schüler:innen können eigene Prüfungen erstellen (Migration 0063_eigene_pruefungen).
- Tutor: „Für den Lehrer merken“ entfernt.
- „Heute“ der Lehrkraft zeigt nur Prüfungen eigener Kurse.

## Umsetzung

Vier Subagents in getrennten Arbeitsverzeichnissen (Baukasten, Schüler, Lehrkraft, Gruppen und Hilfen), Tests p125 bis p128, zusammengeführt in einem PR (#125, Label `alle-tests`).

Verwandt: [[Wissen: Aktives Feedback und Tutor-Seitenchat]]. Parallel wurde die Einführungs-Tour neu gemacht (PR #118).
