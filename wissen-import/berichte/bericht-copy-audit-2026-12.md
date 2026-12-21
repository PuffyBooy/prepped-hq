---
titel: Bericht: Copy-Audit der Texte (Dezember 2026)
bereich: berichte
---
# Bericht: Copy-Audit der Texte (Dezember 2026)

Zusammenfassung von `docs/copy-audit/` im Prepped-Repo (README, Gesamtbewertung, Endentscheidung, Umsetzung). Geprüft wurden alle Texte auf prepped.at und in der App. Nur Analyse: Am App-Code wurde nichts geändert. Der verbindliche Leitfaden daraus steht in „Schreibregeln für Texte“.

## Ergebnis

**6 von 10** (App-Microcopy etwa 7, Marketing und Ratgeber etwa 6). Prepped schreibt besser als die meisten Lern-Apps im deutschsprachigen Raum: sauber, österreichisch, Fehlermeldungen nennen meist den nächsten Schritt. Vier Gründe drücken die Note:

1. **Texte versprechen mehr, als der Code hält.** Beispiele: Gratis-Übungen auf der Startseite, obwohl sie im Gratis-Plan gesperrt sind; „Nur für dich“ beim Hochladen, obwohl Lehrkräfte und Admin den Stoff sehen; „Keine Werbung“ auf Über-uns; zwei verschiedene Enddaten der Startphase; widersprüchliche Ratgeber-Artikel zur Jahresnote bei der Matura (insgesamt 21 Widersprüche).
2. **Derselbe Satz an zu vielen Stellen** (der Ablauf hochladen, lernen, abhaken).
3. **Slogan-Formeln:** Dreiklänge, Paare mit Punkt, „auf einen Blick“, „Kurz und ehrlich“.
4. **Uneinheitliche Begriffe:** Lernstapel, Upload, Stoff, Probetest, Probeschularbeit; Plan, Abo, Paket; Account, Konto, Profil.

Weg zu 7: alle P0- und P1-Funde umsetzen, Widersprüche bereinigen, Glossar durchziehen. Weg zu 8: danach eine Kürzungsrunde im Marketing.

## Zahlen

| | Anzahl |
|---|---:|
| Untersuchte deutsche Texte | 13.986 |
| Texte mit Empfehlung | 3.005 |
| Zeilen in der Änderungsliste (P0 / P1 / P2 / P3) | 885 (12 / 133 / 321 / 419) |
| Löschen / Kürzen / Umformulieren / Umbenennen | 370 / 419 / 1.004 / 382 |
| Wörter vorher und nachher (mindestens) | 92.098 und 87.127 (−5 %) |

Stärkste Kürzungen: Preisseite und Tour je −40 %, Heute −23 %, Startseite, Schulen und Registrierung je −20 %.

## Methode

Texte mit dem TypeScript-Compiler aus dem Code gelesen, echte Seiten angesehen (107 öffentliche und 330 App-Screenshots), zwölf Prüfungen (acht Rollen von Copywriter bis Schüler:in, vier Bereichsprüfer), 103 Konflikte diskutiert, 398 Entscheidungen einer Chefredaktion (135 Vorschläge geändert, 107 abgelehnt, 156 nur als Muster), zuletzt jede Aussage über Preis, Plan, Sichtbarkeit und Datenstandort am Code gegengeprüft. Falsche Agent-Vorschläge (z. B. „Daten bleiben in der EU“) wurden verworfen.

## Wichtige Entscheidungen

- Schutz-Texte bleiben: Datenschutz-, Sicherheits- und Barrierefreiheits-Hinweise, Sichtbarkeitszeilen, der Uhr-Satz zur Tutor-Zeit und die Erklärung von Gruppe, Klasse und Kurs.
- „3 Uploads“ wird zu „3-mal Stoff hochladen im Monat (je bis zu 10 Dateien)“.
- Lob mit Anlass bleibt („Passt.“, „Du bist prepped.“); Emojis und Ausrufezeichen-Ketten entfallen.
- „Be prepped“ nur als Logo-Zusatz; „Februar“ statt „Feber“, „Jänner“ bleibt; Preis als „6,99 €“.
- Tour: „Wir zeigen dir kurz, wo alles ist.“ statt „in einer Minute“.
- Ein Code-Feld bei der Registrierung statt mehrerer; „Unter 18 zahlen deine Eltern.“ direkt an der Plus-Karte; gesperrte Plus-Funktionen als Textknopf mit Grund.
- Jede Limit-Meldung sagt, wann es wieder geht.
- Ein Startphase-Datum überall: 30.1.2027.

## Reihenfolge der Umsetzung

| Stufe | Inhalt |
|---|---|
| 0 | zwölf P0-Zeilen mit falschen Versprechen und Widersprüchen; Rechtstexte und Ratgeber erst prüfen lassen |
| 1 | Conversion-Pfad: Hero-Satz, ein Code-Feld, neue Preisseite mit nur Gebautem, Unter-18-Zeile, Kündbarkeit nur wie gebaut |
| 2 | Glossar in einem PR durchziehen, damit keine gemischten Zustände entstehen |
| 3 | Hilfe und FAQ zusammenführen, Tour kürzen, Limit-Meldungen ergänzen |

Jede Stufe ist ein eigener PR mit Tests; Texte immer in Deutsch und Englisch anlegen.

## Grenzen

Rechtstexte wurden nur mit „Prüfen“ markiert und nicht umgeschrieben. KI-generierte Lerninhalte, die englische Fassung und die Sacré-Coeur-Installation waren nicht Teil des Audits. Nicht zugänglich waren echte Zahlungsabläufe, echte Mails und Google-Login.
