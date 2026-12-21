---
titel: Sacré Coeur: Umzug auf den main-Code
bereich: technik
---

# Sacré Coeur: Umzug auf den main-Code

Die Schul-Installation `sacrecoeur.prepped.at` lief ursprünglich auf einem eigenen Zweig (`sacre-coeur`). Am 8.12.2026 wurde entschieden, sie auf den gemeinsamen main-Code umzuziehen.

## Entscheidung

**Weg B:** eigene Installation (`~/SacreLernen`) mit eigener Datenbank, aber main-Code. Plan: `plaene/sacre-coeur-umzug.md`. Bedingung von Alex: Live umstellen erst auf ausdrückliches Go. Bauen und Probelauf auf `test-sc` sind erlaubt. Abgaben und alle bisherigen Schulfunktionen müssen erhalten bleiben (bestätigt).

## Inhalt von PR #130

- **Schul-Modus** über `SCHUL_INSTALLATION=sacre-coeur` (`lib/schul-installation.ts`): `/` leitet zum Login, Werbeseiten gehen zu prepped.at, Schulmarke, Registrierung standardmäßig nur mit Code, noindex, Route `konto-da`.
- Das Cookie bleibt über `COOKIE_DOMAIN=prepped.at` (Präfix „sc“), niemand wird ausgeloggt.
- `scripts/migrate-bruecke.ts` holt die main-Migrationen 0042/0043 nach (Sacré Coeur hatte `stoff_bau` unter diesen Nummern mit späterem `when`).
- `scripts/schul-einrichtung.ts` läuft bei jedem Deploy, legt die Schule an und ordnet Konten, Klassen und Kurse ohne Schule zu.
- `scripts/schul-inhalte.sh` mit `SCHUL_INHALTE`: die 74 Sacré-Coeur-Lerndateien.
- Anleitung `docs/sacre-coeur-umzug.md`, Test p132 (später p134 umbenannt).
- Probelauf mit Testdaten ok, Abgaben geprüft.

## Ablauf

- 9.12.: Alex gab das Go. Das Mergen durch Claude blockierte der Auto-Modus, deshalb merged Alex PR #130 selbst (9.12. 10:13 Wien). Server-Schritte für ihn: Timer stoppen, Backup, `.env`, Checkout main, `schul-inhalte.sh`, Deploy, `auto-update-einrichten --zweig main`.
- 9.12. mittags: Umstellung erfolgt, `sacrecoeur.prepped.at` läuft auf main im Schul-Modus.
- PR #132 (gemergt 9.12.): Der Schulname in der Kopfzeile wird nicht mehr gekürzt, ein Klick darauf führt in der Schul-Installation zu „/“. Der Link „Sacré Coeur? Hier anmelden“ auf dem prepped.at-Login bleibt vorerst.

## Später (21.12.)

Bewertung „eine Datenbank für alles“: jetzt nicht zusammenlegen. Neue Schulen kommen in die Datenbank von prepped.at, Sacré Coeur bleibt getrennt. Offene Frage an Alex nach einem konkreten Anlass.

Rechtstexte auf der Schul-Installation wurden noch nicht angepasst (siehe [[Rechts-Check und Rechtstexte]]). Allgemein zu Installationen siehe [[Prepped: Überblick und Chronik]].
