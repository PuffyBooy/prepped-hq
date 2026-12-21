---
titel: Architektur: Container, Technik und Aufbau des HQ
bereich: technik
---
# Architektur: Container, Technik und Aufbau des HQ

Zusammenfassung von `docs/ARCHITEKTUR.md` im HQ-Repo (Stand 17.12.2026). Bei Widerspruch zum Entwurf gilt `docs/` vor `entwurf/`.

## Überblick

```
Internet -> gemeinsamer Eingang (Caddy, ~/eingang)
   prepped.at -> Prepped          team.prepped.at -> Prepped HQ
   sacrecoeur -> Sacré Coeur      mail.prepped.at -> Stalwart (Mail-Ports direkt)
HQ -> Prepped: Lese-Schnittstelle, nur intern auf dem Server
```

- Gleicher Server, aber je Anwendung eigene Container, Datenbank, Geheimnisse, Backups und eigenes Auto-Update.
- Die App lauscht nur lokal, der Eingang leitet `team.prepped.at` weiter.

## Technik (fest)

- Next.js 16 (App Router), React 19, TypeScript strikt. Vor Routing-, Caching- oder Middleware-Code die Doku unter `node_modules/next/dist/docs/` lesen.
- PostgreSQL 17 mit Drizzle ORM, Migrationen in `drizzle/`.
- better-auth: Passwort, Passkey, TOTP-2FA. Zod für jede Eingabe.
- Echtzeit über Postgres `LISTEN/NOTIFY` und Server-Sent Events. Kein Redis, kein WebSocket-Server.
- Suche: Postgres-Volltext (`german`). Kein Elasticsearch.
- CSS: schlichtes CSS mit Variablen, kein Tailwind. Schriften Inter und Inter Tight, selbst gehostet.
- Tests: Vitest für Logik und Rechte, Playwright für die wichtigsten Abläufe.
- **Keine eingebaute KI.** Stattdessen ein MCP-Connector (siehe „Architektur: Rechte, Datenbank, Echtzeit und KI-Anbindung“).

## Container

| Container | Aufgabe |
|---|---|
| `hq-app` | Seiten und API, Echtzeit-Strom, MCP-Endpunkt `/mcp` |
| `hq-worker` | gleiches Image ohne Port: Zeitplan und Hintergrund-Jobs (Kalender-Abgleich, Buffer-Status, GitHub-Releases, Wochenbericht montags 7:30, Fristen-Erinnerungen, Mail-Abholung, Datenschutz-Fristen) |
| `hq-db` | PostgreSQL 17, nur im internen Docker-Netz |
| `stalwart` | Mail-Server im Ordner `mail/` mit eigener Compose-Datei |

Volumes: `hq-db-daten`, `hq-dateien` (Anhänge, Marken-Ordner), `stalwart-daten`.
Jobs laufen über eine Tabelle `job` (`FOR UPDATE SKIP LOCKED`), ohne Queue-Software.

## Programm-Aufbau

- `app/` mit Login-Bereich, dem HQ-Bereich (Menü in drei Gruppen, Kopfzeile, Suche, Glocke) und API-Routen (`gesund`, `echtzeit`, `dateien/[id]`, `mcp`).
- `components/`: Seite, Kopfzeile, Tabelle, Panel, Dialog, Leerzustand, Filter, Tabs, Status.
- `lib/`: Datenbank-Schema, Anmeldung, **Rechte (`rechte.ts`, einzige Entscheidungsstelle)**, Protokoll, Echtzeit, Suche, Prepped-Client, Integrationen, Jobs.
- `scripts/`: Deploy, Migration, Owner anlegen, Seed.

## Integrationen

| Dienst | Wofür | Zugang |
|---|---|---|
| Google Kalender | Termine je Person | OAuth, Token verschlüsselt |
| Buffer | Social-Posts planen | API-Schlüssel |
| GitHub | Releases, PRs, Tags des Prepped-Repos | Token, nur lesen |
| Sentry | Fehler Top 5, Uptime | Token, nur lesen |
| PostHog (EU) | Trichter, Kohorten | Schlüssel, nur lesen, nur Summen |
| Stalwart | Postfächer und Mails | JMAP und Verwaltungs-API |
| Brevo | ausgehende Mails | SMTP-Relay und API |
| Stripe | ab 1.9.2027 Abo-Zahlen | eingeschränkter Schlüssel, nur lesen |

Alle Schlüssel liegen nur in der `.env` am Server. Die Liste der Umgebungsvariablen (nur Namen) steht in `.env.example`.

## Dateien und Betrieb

- Uploads in `hq-dateien`, Pfad nach Bereich und Datum, Dateiname zufällig, Auslieferung nur über `api/dateien/[id]` mit Rechte-Prüfung. Grenze 50 MB je Datei.
- Überwachung: Sentry-Projekt `prepped-hq` und ein Uptime-Monitor auf `/api/gesund`.
- Details zu Server, Backup und Update: „Betrieb: Server, Backup und Auto-Update“.
