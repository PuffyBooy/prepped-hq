---
titel: Leistung, Alarme und Fehlerüberwachung
bereich: technik
---

# Leistung, Alarme und Fehlerüberwachung

## PR #124 "Leistung, Layout, Sentry, Build" (3.12.2026, gemergt 6.12.)

- Halbierte Datenbank-Abfragen, Migration 0064 (Leistungs-Indizes), DB-Zeitlimits (`DB_VERBINDUNGEN`, `DB_WARTEN_MS`, `DB_ABFRAGE_LIMIT_MS`).
- Service Worker `prepped-v4` (behebt "altes Design aus dem Cache"); Markdown/KaTeX lazy geladen; Layout-Fixes im Admin.
- `@sentry/nextjs`: Tracing, Replay nur mit Einwilligung, Tunnel `/api/fehler`.
- **Image-Build auf GitHub** (`.github/workflows/image.yml` → ghcr.io): aktiv erst, wenn `APP_BILD_QUELLE` in der `.env` gesetzt ist; Anleitung `docs/server-image-von-github.md`. Offen am Server: Registry-Login und `APP_BILD_QUELLE`.
- Sentry-Zugang (Token, Org, Projekt) als Umgebungswerte oder Repo-Secrets. Datenschutz-Text für Sentry und Replay ist im PR. Offen: pg-Abfragen erscheinen nicht als Sentry-Spans.
- Werbung wurde abgeraten (unter 14, DSA).

## Pixelvergleich p114 (Referenzbilder)

Referenzbilder **immer in der CI erzeugen** (lokal rendert anders): Workflow "Tests" mit `bilder_neu=true` starten, der Job "Referenzbilder übernehmen" committet sie, danach ist ein normaler Dispatch nötig (Bot-Pushes starten keinen PR-Lauf). Toleranz 1 %, weil GitHub-Runner-Images wechseln. Bei Änderungen an Login, Personen, Person oder Darstellung (oder nach Merges mit solchen Änderungen) Bilder neu erzeugen. Details zur Teststruktur siehe auch [[Handy- und iPad-Tests]].

## Alarm "Seite langsam" (PR #134, 10.12.2026)

- Anlass: häufige Alarm-Mails. Sie stammen von Prepped selbst (`lib/alarme.ts`), nicht von Sentry.
- Sentry-Serverdaten über 7 Tage waren unauffällig (Startseite p95 0,28 s, Login 0,65 s, Schulseite 1,3 s, Kaltstart 3,3 s). **Browser-Spans kamen nie an:** Der Tunnel `/api/fehler` verwarf `item_count`, daher lehnte das Relay SDK-v11-Span-Container ab. Behoben.
- Neue Alarmlogik: Alarm bei mehr als **5 % langsamer Anfragen in 15 Minuten** (neue Messwert-Zeilen der Art "langsam"); `/api/*` wird bis zu den Kopfzeilen gemessen; Hochladen und Dateien sind ausgenommen; Entwarnung erst nach 30 Minuten Ruhe. Ruhezeit gilt nur für langsam, Fehlerquote und RAM.
- **Empfehlung:** bei Sentry (EU, Tunnel, Datenschutz) bleiben, kein zusätzliches Tool.

## Seitenwechsel schneller (PR #133, 9.12.2026)

Ladebalken und Seitenwechsel beschleunigt (Messwerte und Änderungen im PR).

## Überwachung

Sentry-Uptime-Monitore (Projekt prepped, alle 5 Minuten, Gesundheits-Endpunkt) für prepped.at und die Sacré-Coeur-Installation. Früherer Heartbeat und Fehler-Sammler siehe [[Mega-Plan: Prepped für alle Schulen]]. Nutzungsmessung: [[Nutzungsmessung: PostHog und Sentry]].
