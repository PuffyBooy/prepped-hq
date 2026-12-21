---
titel: Wissen: Prepped für HTL und HAK: Informatik
bereich: produkt
---

# Prepped für HTL und HAK: Programmieren und Datenbanken

Plan vom 14.12.2026. Anlass war die Frage, ob Prepped für eine „HRL“ (vermutlich HTL) taugt, vor allem für Programmieren und Datenbanken. Zunächst nur Plan und Skizzen; gebaut wird je Etappe erst auf ausdrückliches Startsignal.

## Sechs Bausteine

1. Code-Feld (Tests, gestufte Tipps)
2. SQL-Übung (Beispiel-Datenbank, Ergebnisvergleich)
3. ER-Diagramm (zu Relationen zu CREATE TABLE)
4. Ablauf verfolgen (Debugger plus Vorhersage)
5. Lehrkraft-Programmieraufgabe mit Tests (kein Benoten)
6. Diplomarbeit-Begleiter

Neuer Fach-Typ „Informatik & Technik“ (vorher fiel Informatik in `lib/fach-typ.ts` unter Mathe/Naturwissenschaft).

## Technik-Entscheidung

Python (Pyodide, MPL-2.0), JavaScript und SQL (PGlite) laufen nur im Browser bzw. Worker. Fremder Code läuft nie auf dem Server (1 CPU). Java und C#: CheerpJ ist für kommerzielle Seiten lizenzpflichtig, daher später mit Lizenz oder eigenem Ausführ-Server (Judge0/Piston).

Etappen: 1 Code-Feld, 2 SQL und ER, 3 Ablauf/Puzzle, 4 Lehrkraft-Tests, 5 Diplomarbeit, 6 weitere Sprachen und Fächer. Am 14.12. wurde „Python und SQL zuerst“ gewählt, Java und C# später.

## Stand

**Etappe 1** (PR #162, gemergt 15.12.2026): Schalter `code_feld` (Tester), keine Migration. Baustein `code` (`lib/code/`, `components/bloecke/CodeFeld.tsx`). Python über Pyodide 314.0.8, JS. Ausführung in einem unsichtbaren iframe mit `sandbox=allow-scripts` (eigene Sicherheitsregel unter `/api/code/`) plus klassischem Blob-Worker, 6 Sekunden Zeitlimit. Code-Dateien sind hochladbar; Uploads von .html, .xml und .js bleiben bewusst gesperrt. Test p191.

**Etappe 2** (PR #172, gemergt 16.12.2026): Schalter `sql_uebung` und `er_diagramm` (Tester), keine Migration. PGlite 0.6.3 (Apache-2.0) im selben Sandbox-Rahmen. Bausteine `sql` und `er` samt Vergleichslogik. Tests p220 (SQL), p221 (ER).

Beide Etappen gingen über den Mega-PR #170. Etappe 3 (Ablauf/Puzzle) erst auf Startsignal.

## Technische Hinweise

- Der Turbopack-Build mag symlinkte `node_modules` in Arbeitsverzeichnissen nicht (dort `npm ci`).
- Nach einem abgebrochenen Build können Hilfsprozesse die Test-Sperrdatei halten.
- Das Code-Feld setzt `data-bereit` nach der Hydration, Test p191 wartet darauf.

## Offene Fragen

Ist mit „HRL“ die HTL gemeint? Gibt es eine Testschule? Welche Sprache im ersten Jahrgang (Java, C#, Python)? Datenbanken im Unterricht? Diplomarbeit früher?

Verwandt: [[Wissen: Baukasten zeichnet selbst und freie Webbilder]].
