---
titel: Betrieb: Server, Backup und Auto-Update
bereich: technik
---
# Betrieb: Server, Backup und Auto-Update

Zusammenfassung von `docs/BETRIEB.md` im HQ-Repo (Stand 17.12.2026). Dort stehen alle Befehle; diese Seite gibt den Überblick.

## Wo das HQ läuft

- Gleicher Server wie prepped.at (Oracle Cloud Frankfurt, ARM, Ubuntu, Docker + Caddy), aber mit **eigenen Containern, eigener Datenbank, eigenen Geheimnissen, eigenen Backups und eigenem Auto-Update**.
- Ordner am Server: `~/prepped-hq`, Installationsname `prepped-hq`.
- Container: `hq-app` (Webseite), `hq-worker` (Hintergrund), `hq-db` (PostgreSQL 17).
- Port nur intern (`127.0.0.1:3040`). Von außen erreichbar ist nur `https://team.prepped.at` über den gemeinsamen Eingang (Caddy).
- Das Image baut GitHub Actions für ARM und legt es in der GitHub Container Registry ab (privat).
- Platzbedarf: etwa 1,5 GB freier Arbeitsspeicher. Reicht das nicht, braucht das HQ einen zweiten kleinen Server.

## Reihenfolge der Einrichtung

1. Voraussetzungen prüfen (Docker, Compose, freier Speicher).
2. DNS-Eintrag `team` und ein eigener PR im Prepped-Repo, damit der Eingang `team.prepped.at` kennt (feste Subdomain plus Caddy-Block).
3. Ordner klonen, `.env` aus `.env.example` anlegen (Rechte 600). Geheimnisse nur dort, nie im Repo.
4. Image holen (einmalige Anmeldung an der Registry mit einem Leserecht-Token), `scripts/deploy.sh` ausführen, `/api/gesund` prüfen.
5. Auto-Update und Backup per cron einrichten.
6. Ersten Owner per Skript anlegen (keine Selbst-Registrierung), danach zuerst 2FA einrichten.

`scripts/installieren.sh` erledigt die Schritte 1 und 3 bis 7 in einem Rutsch.

## Auto-Update

- Der Server fragt alle 2 Minuten, ob auf `main` ein neuer Stand mit fertigem Image da ist (`scripts/auto-update.sh`).
- Ablauf: Sicherung, Image tauschen, Migrationen, `/api/gesund` prüfen, sonst automatisch zurück zur vorigen Version.
- Image gibt es erst nach grünen Tests. Status: `backups/.update-status`. Von Hand zurück: `scripts/deploy.sh --vorher`.

## Backups

- Jede Nacht um 03:30: `pg_dump` (verschlüsselt mit der Backup-Passphrase) plus das Datei-Volume `hq-dateien`. 14 Nächte bleiben am Server. Vor jedem Update läuft zusätzlich ein Backup.
- Die Offsite-Kopie soll an denselben Ort wie bei Prepped gehen. Der Ort ist noch nicht bestätigt (offener Punkt).
- **Wichtig:** Ohne Backup-Passphrase ist kein Backup lesbar, ohne den Verschlüsselungsschlüssel sind gespeicherte Zugangsdaten unlesbar. Beides gehört in den Passwort-Manager.
- Das Volume des Mail-Servers (`stalwart-daten`) ist **nicht** im HQ-Backup.

### Wiederherstellung testen

- `scripts/restore-test.sh` spielt das neueste Backup in eine eigene Test-Datenbank ein, prüft Tabellen und Zeilenzahlen und löscht sie wieder. Die echte Datenbank bleibt unberührt. Empfehlung: einmal im Monat und nach größeren Änderungen.
- Geprüft ist das Skript mit PostgreSQL 16 ohne Docker. Der Lauf im Container mit PostgreSQL 17 am echten Server steht noch aus.
- Der Ernstfall (echte Datenbank ersetzen) ist von Hand beschrieben und am Server noch nie gemacht worden.

## Owner ohne Zugang

Es gibt bewusst kein Skript, das ein Passwort setzt, weil es auch ein Weg für Angreifer wäre. Vorsorge: 2FA-Ersatzcodes und Passwort im Passwort-Manager. Ein „Passwort vergessen“-Weg per Mail funktioniert erst, wenn Brevo verbunden ist.

## Wenn etwas hakt

| Problem | Erste Prüfung |
|---|---|
| `/api/gesund` meldet 503 | Logs von `hq-db` und `hq-app`; meist falsches Datenbank-Passwort in `.env` oder Datenbank startet noch |
| `team.prepped.at` zeigt nichts | PR im Prepped-Repo gemergt? DNS-Eintrag gesetzt? |
| Update bleibt aus | `backups/.update-status`, Log des Auto-Updates; gibt es das Image zum Commit? |
| Server langsam | `docker stats`; Speichergrenzen in `.env` senken oder zweiten Server nehmen |

Weiter: Anbindungen (Google, GitHub, Handy-App) siehe „Betrieb: Anbindungen und Handy-App“, Mail-Server siehe „Mail: Stalwart, Brevo und Postfach“.
