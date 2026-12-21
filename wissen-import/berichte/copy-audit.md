---
titel: Wissen: Copy-Audit und weniger Text
bereich: berichte
---

# Copy-/UX-Writing-Audit vom 20.12.2026

Beauftragt am 17.12., durchgeführt am 20.12.2026. Nur Analyse (kein App-Code im Audit selbst). 12 Prüf-Rollen plus Chefredaktion.

## Ablage

Im Repo unter `docs/copy-audit/` (Berichte 01 bis 15 plus Anhang) und `PREPPED_WRITING_GUIDELINES.md`, verbindlich für neue Texte und KI-Texte. Eine Kopie mit 437 Screenshots liegt in der Projektablage. PR #180.

## Ergebnis

Note **6 von 10**. 13.986 Texte geprüft, 885 Zeilen Änderungsliste (davon 12 P0), 21 Widersprüche zwischen Text und Code.

## Entscheidungen der Chefredaktion

- Begriffe: „Konto“ statt „Account“. „Plan“. Thementest, Probeschularbeit und Probematura sind getrennt. „Lernstapel“ nur in der App, öffentlich „Stoff hochladen“.
- „Kooperationen“ statt „Sponsoring“. Eine Seite `/hilfe` (die alte /faq leitet um). „Februar“ statt „Feber“.
- Tutor-Formel: „Er gibt dir zuerst einen Tipp, nicht gleich die Lösung.“
- „Eure Schule. Eure Farbe.“ wird zu „Eure Schule stellt Prepped ein.“, die Funktion heißt „Schuleinstellungen“.
- Alle Auswahlfelder nutzen `Auswahl.tsx`, alle `confirm` sind Prepped-Dialoge.
- „Wer sieht was“ erst entfernen, wenn „Nur für dich“ korrigiert ist.

## Hauptanliegen: viel weniger Text

Niemand liest Regel-Kästen vor dem Knopf. Neue Regel: Überschrift plus höchstens ein Satz sichtbar, der Rest in einem aufklappbaren „Mehr dazu“ (`<details>`). Umgesetzt für alle Schüler-Seiten, Startseite und Preise (meist rund 50 % weniger Wörter). Hochladen-Seite umgebaut (`details.bau-mehr`).

Zusätzlich: etwa 240 Texte klingen natürlicher (keine Gedankenstriche, Emojis oder „Stark!“-Floskeln, kein App-„ich“). PR #180 wurde am 21.12.2026 gegen 9:33 gemergt.

## Die 7 offenen Fragen (alle am 21.12. beantwortet, PR #185 gemergt)

- Preise: Plus 6,99 € pro Monat oder 49 € pro Schuljahr, Pass 3,99 € für 7 Tage, Duo 9,99 € für zwei beliebige Personen, Team 14,99 € für 3 bis 6 Personen. Schulen stehen nicht auf der Preisseite.
- Der Gruppen-Pass gilt nur in der Startphase, danach Team. Im Code endet er noch nicht von selbst, nur die Texte sind angepasst.
- Presse nennt nur „Alex, Gründer“ (ohne persönliche Angaben).
- Instagram-DMs werden beantwortet (Kontaktseite, @preppedat).
- „Keine Werbung“ entfällt überall, „Kein Verkauf von Daten“ bleibt.
- Reihenfolge der Schuleinstellungen: Mitglieder, KI an/aus, dann Logo und Farbe.
- `/faq` (deutsch) leitet auf `/hilfe#fragen`. Die englische `/en/faq` bleibt, weil `/hilfe` in SEITEN für englische Konten die App-Hilfe auf Deutsch macht.

Kooperationen kamen parallel aus PR #184 (inklusive Social-Links in `lib/social.ts`).

## Offen

„Preis folgt“ auf `/konto/plan` bleibt, bis das Bezahlen an ist (Tests p101 und p150). Duo, Pass und Team existieren nur als Preistext, nicht kaufbar.

Verwandt: [[Wissen: Bezahlen für Plus mit Stripe]], [[Wissen: Mehrsprachigkeit und Englisch]].
