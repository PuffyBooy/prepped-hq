---
titel: Prepped HQ: Bau und Betrieb
bereich: technik
---

# Prepped HQ: Bau und Betrieb

Bauphase des HQ ab 20.12.2026, je Etappe ein Branch und ein Pull Request im Repo `prepped-hq`; gemerged wird von Hand durch den Owner. Ziel und Entscheidungen: [[Prepped HQ: Ziel und Entscheidungen]].

## Stand 21.12.2026

- Etappen 0-8 gemergt (u. a. Worker-Fix #13, Prepped-Anbindung #11, Meldungen und Schulen #12).
- Auf Wunsch ein "Mega-PR" #17 (enthält E9 Social/Marke/Wissen, E10 Releases/Wochenbericht, E11 MCP unter `/mcp` mit OAuth, E12 PWA, axe-Test, Restore-Test, DATENSCHUTZ.md; Migrationen 0010-0012). Gemergt zusammen mit #18 (E13). #14-#16 wurden geschlossen.
- Im PLAN stehen die meisten Haken als "[~]": CI, Browser und echte Dienste sind noch nicht geprüft.
- **Prepped-Seite der Schnittstelle** (`/api/intern/hq/*` und Schlüsselverwaltung im Prepped-Admin unter Sicherheit) ist als Prepped-PR #182 gemergt (Migration 0084; Aufbewahrung der Umfrage-Antworten von 24 auf 12 Monate gekürzt, Widerspruch möglich). Nächster Schritt: Schlüssel erzeugen und in die HQ-Umgebung eintragen; bis dahin zeigen Zahlen/Nutzer "nicht verbunden".
- **Docker-Netz:** Gewählt wurde ein gemeinsames Docker-Netz (HQ-PR #19): `docker-compose.prepped-netz.yml`; `deploy.sh` setzt `COMPOSE_FILE` nur, wenn das Netz `prepped_default` existiert (sonst `PREPPED_NETZ` setzen). Stalwart hängt im Netz `prepped-hq_default`, erreichbar intern per `STALWART_URL`. Am Server noch ungetestet; Stalwart selbst ist noch nicht aufgesetzt (siehe `mail/README.md` im Repo).

## Server-Stolpersteine

- Der gemeinsame Eingang (Caddy) liegt in `~/eingang`, **nicht** in `~/Prepped/eingang`. Das Auto-Update fasst ihn nicht an. Nach Änderungen Caddyfile und docker-compose.yml aus dem Prepped-Repo dorthin kopieren und `docker compose up -d --force-recreate` ausführen. Sonst landet `team.prepped.at` im Auffangblock (und wird auf Sacré Coeur geleitet). Danach antwortet `/anmelden` mit 200.
- Owner-Konto anlegen: `docker compose run --rm -it hq-app node_modules/.bin/tsx scripts/owner-erstellen.ts`.
- Optionale Umgebungswerte (alle in der `.env` am Server, nie im Repo) sind noch leer: Sentry-Token und Org, PostHog-Projekt und Lese-Key, Brevo-SMTP, GitHub-Token (nur lesend), Buffer, Mail-Absender. Sentry-Org-Tokens heißen in der Oberfläche "Organization Tokens".
- Brevo: Domain prepped.at ist seit 16.12. verifiziert.

## CI und lokale Tests

- ci.yml hatte einen YAML-Fehler (behoben in #10). E2E-Selektoren scheitern oft am Strict-Mode: `exact` oder `first` verwenden.
- Lokal ohne Docker: PGlite-Server auf 127.0.0.1:5545 (nur eine Verbindung), Tests mit `npx vitest run --no-file-parallelism`.
- Konvention der Browser-Tests (wie bei Prepped): letzte Zeile "N ok, 0 fehlgeschlagen", sonst gilt der Lauf als rot.
- Lint und Typecheck vor jedem PR; volle Testsuite nur in GitHub Actions.

## Offen

- Schlüssel für die Prepped-Schnittstelle erzeugen und eintragen.
- Docker-Netz und Eingang am Server prüfen, Stalwart aufsetzen.
- Optionale Dienste (Sentry, PostHog, Brevo, Buffer, GitHub) anbinden.
- Haken im PLAN nach echter Prüfung von "[~]" auf "[x]" setzen.
