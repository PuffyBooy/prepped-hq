# CLAUDE.md – Prepped HQ

Prepped HQ ist die **interne Firmen-Plattform** von Prepped (Lernplattform für Schüler:innen in Österreich, prepped.at).
Sie läuft als **eigene App unter `team.prepped.at`** mit eigenem Login und eigener Datenbank, getrennt von den
Prepped-Konten der Schüler:innen. Nutzer:innen: Gründer Alex (Owner) und ein kleines Team (Social Media, Entwicklung,
Support, externe Grafik). Das HQ soll sich wie eine **ruhige Status- und Admin-Übersicht** anfühlen, nicht wie eine
bunte App.

Dieses Repo enthält am Anfang nur den Plan. Gebaut wird Etappe für Etappe nach `docs/PLAN.md`.

## Erst lesen

1. `docs/PLAN.md` – Etappen in Bau-Reihenfolge, jede mit „Fertig, wenn“. **Immer nur die nächste offene Etappe bauen.**
2. `docs/ARCHITEKTUR.md` – Technik, Container, Datenbank-Tabellen, Rechte, Schnittstellen.
3. `docs/SEITEN.md` – jede Seite mit Inhalt, Funktionen und Rechten.
4. `docs/MAIL.md` – Mail-Bereich (Stalwart, Brevo, IMAP).
5. `entwurf/` – der freigegebene klickbare Design-Entwurf. Siehe `entwurf/README.md`, wie man ihn liest.

Wenn Plan und Entwurf sich widersprechen, gilt: **`docs/` vor `entwurf/`**. Der Entwurf zeigt Aussehen und Abläufe, die
Docs halten die späteren Entscheidungen fest (z. B. eigener Mail-Server mit Stalwart, keine eingebaute KI).

## Sprache

- Mit Alex **immer Deutsch** sprechen, kurz und in ganzen Sätzen. Alex ist Schüler und hat unter der Woche meist erst
  ab ca. 17:00 (Wien) Zeit.
- Oberfläche komplett **Deutsch (Österreich)**. Datum `16.12.2026`, Zeit `18:00`, Wochen `KW 51`, Zeitzone
  `Europe/Vienna`. „Jänner“ ist erlaubt.
- Docs, Kommentare, Commit-Nachrichten und PR-Texte auf Deutsch.
- Code-Namen wie im Prepped-Repo gerne deutsch (`aufgabe`, `kanal`, `zustaendig_id`), Framework-Begriffe bleiben englisch.
- Gendern mit Doppelpunkt: Schüler:innen, Nutzer:innen.

## Arbeitsweise

- **Subagents nutzen** (Alex' ausdrücklicher Wunsch): unabhängige Teile einer Etappe parallel an Subagents geben
  (z. B. Datenbank + Schnittstelle + Oberfläche), `Explore` für Suchen im Code, vor jedem PR ein Subagent, der den Diff
  gegen „Fertig, wenn“, Rechte und Datenschutz-Regeln prüft. Jedem Subagent die nötigen Dateien aus `docs/` nennen.
- Pro Etappe ein Branch `etappe-<nr>-<kurzname>` und ein Pull Request. Alex merged selbst.
- Vor dem PR: `npm run lint`, `npm run typecheck`, gezielte Tests. Die volle Testsuite und Builds laufen in GitHub
  Actions (lange Läufe nicht lokal wiederholen).
- Am Ende jeder Etappe: Haken in `docs/PLAN.md` setzen, Abweichungen dort kurz notieren.
- Unklarheiten, die das Ziel verändern: Alex fragen, mit einer Empfehlung. Kleinigkeiten selbst entscheiden und im PR
  erwähnen.
- Nichts erfinden, was nicht im Plan steht. Neue Ideen in `docs/PLAN.md` unter „Ideen für später“ notieren.

## Technik (fest)

- **Next.js 16** (App Router), React 19, TypeScript strikt. Wichtig: Next.js 16 hat Änderungen gegenüber älterem
  Wissen. Vor dem Schreiben von Routing-, Caching- oder Middleware-Code die Doku in `node_modules/next/dist/docs/` lesen.
- **PostgreSQL 17** (eigene Datenbank, nur intern erreichbar) mit **Drizzle ORM** und Migrationen in `drizzle/`.
- **better-auth** mit Passkey und TOTP-2FA (2FA freiwillig, Owner kann Pflicht einschalten).
- **Zod** für jede Eingabe an Server-Actions und API-Routen.
- **Echtzeit:** Postgres `LISTEN/NOTIFY` + Server-Sent Events. Kein Redis, kein WebSocket-Server.
- **Suche:** Postgres-Volltext (`german`). Kein Elasticsearch.
- **CSS:** schlichtes CSS mit Variablen (wie Prepped), kein Tailwind, keine UI-Bibliothek mit eigenem Look.
- **Tests:** Vitest für Logik und Rechte, Playwright für die wichtigsten Abläufe (Login, Rechte je Rolle).
- **Betrieb:** Docker Compose auf Alex' Server (Oracle Cloud, ARM), hinter dem gemeinsamen Eingang (Caddy) von
  Prepped, Auto-Update wie Prepped. Details in `docs/ARCHITEKTUR.md`.
- **Keine eingebaute KI.** Kein Anthropic-/OpenAI-Aufruf aus dem HQ. Stattdessen stellt das HQ einen **MCP-Connector**
  bereit (Seite „KI verbinden“), über den jede Person ihr eigenes Claude oder ChatGPT mit ihren Rollenrechten anbindet.

## Marke und Look

- Farben: **Ink `#111111`**, **Papier `#f2f2ec`**, **Limette `#c6f432`** (Text auf Limette immer `#111`).
  Warnung `#b45309`, Kritisch `#b91c1c`. Sonst nur die Variablen `--bg --fl --tx --mu --ln --so` (Werte für hell und
  dunkel in `entwurf/seiten/Main.dc.html`, Block `<helmet>`).
- Schriften: **Inter** (400/500/600, Text) und **Inter Tight** (700/800, Überschriften, Zahlen). Selbst gehostet
  (`next/font`), nicht von Google geladen.
- Logo: das Prepped-Zeichen aus dem Prepped-Repo übernehmen (`lib/logo.ts` dort ist die einzige Quelle; Form und
  Farben 1:1 kopieren, nicht nachzeichnen). Kein eigenes HQ-Logo.
- Hell und dunkel, umschaltbar oben rechts, Standard folgt dem System.
- Dichte Werkzeug-Optik: 13 px Text, 12 px Nebentext, Überschriften Inter Tight 14–22 px, Zeilenhöhe ca. 40 px,
  1px-Linien `var(--ln)`, Radius 6–8 px. Keine Verläufe, keine Emojis, keine bunten Chips, keine Kästen in Kästen.
- Die 10 Regeln aus `entwurf/UEBERSICHT.md` gelten für jede Seite (eine H1 + ein Satz, höchstens ein Limetten-Knopf,
  höchstens 5 Tabs, Filter eingeklappt, höchstens zwei Spalten neben dem Menü, Status als Punkt + Wort,
  Leerzustand = ein Satz + ein Knopf).
- Barrierefreiheit: echte Buttons, Links, Labels; Kontrast mindestens 4.5:1; per Tastatur bedienbar; funktioniert am
  Handy (umbrechen statt quetschen).

## Datenschutz und Sicherheit (nie brechen)

- Viele Prepped-Nutzer:innen sind **minderjährig**. Private Lernseiten, Tutor-Chats und Uploads von Schüler:innen
  sind im HQ **nie** standardmäßig sichtbar. Ausnahme nur „Notfall-Einsicht“: nur Owner, mit Pflicht-Grund, zeitlich
  begrenzt, im HQ- **und** im Prepped-Protokoll.
- Aus Prepped kommen ins HQ nur **Zahlen, Konten-Basisdaten, Schul-Anfragen, Meldungen und Wünsche** über die
  Lese-Schnittstelle (siehe `docs/ARCHITEKTUR.md`). Nutzungsdaten nie unter 14, PostHog nur mit Zustimmung.
- HQ-Konten und Prepped-Konten sind komplett getrennt. Ein Prepped-Admin-Login öffnet das HQ nicht und umgekehrt.
- **Rechte werden am Server geprüft**, bei jeder Server-Action und API-Route, nie nur durch Ausblenden im Menü.
  Rolle „Extern“ sieht nur, was ihr ausdrücklich zugewiesen ist.
- Jede Admin-Aktion (Rolle ändern, Zugang entziehen, Einsicht, Löschen, Senden nach außen) landet im Protokoll.
- **Keine Geheimnisse ins Repo.** Schlüssel nur in `.env` am Server (in `.gitignore`), im Repo nur `.env.example` mit
  leeren Werten. Zugangsdaten in der Datenbank verschlüsselt speichern (Schlüssel aus einer Umgebungsvariable).
- Keine Passwörter fremder Dienste im HQ. Die Seite „Zugänge“ ist nur eine Liste, wer wo Zugang hat.
- Nach außen senden (Mail, Social-Post, Chat-Nachricht über KI) nur nach Bestätigung durch einen Menschen.

## Bezug zum Prepped-Repo

- `PuffyBooy/Prepped` nur **nachschlagen** (Logo, Deploy-Stil, better-auth-Einrichtung, Docker, Auto-Update). Keinen
  Code blind kopieren; wenn doch übernommen, Herkunft im Kommentar nennen.
- Änderungen, die **in Prepped** nötig sind (Lese-Schnittstelle, `team` in der TLS-Liste des Eingangs), sind eigene PRs
  im Prepped-Repo und stehen in `docs/PLAN.md` ausdrücklich dabei.

## Beispieldaten

Für Seeds und Tests die erfundenen Daten aus `entwurf/BRIEF.md` verwenden (Team Mia, Jonas, Lena, Sarah; Aufgaben
PRE-1xx; Kanäle #general usw.). Nie echte Schülerdaten in Seeds oder Tests.
