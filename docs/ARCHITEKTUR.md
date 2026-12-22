# Architektur – Prepped HQ

Stand 17.12.2026. Grundlage: Entscheidungen von Alex (16.12.2026) und die Seite „Plan & Architektur“ im Entwurf
(`entwurf/seiten/Plan.dc.html`). Wo der Entwurf etwas anderes sagt (z. B. „kein eigener Mail-Server“), gilt dieses
Dokument.

## Überblick

```
                         Internet :80/:443 (und :25, :465, :587, :993 für Mail)
                                     │
             ┌───────────────────────┴────────────────────────┐
             │ Gemeinsamer Eingang (~/eingang, Caddy)          │  aus dem Prepped-Repo, Ordner eingang/
             └───┬──────────────┬──────────────┬──────────────┘
   prepped.at    │   sacrecoeur │  team.prepped.at              mx.prepped.at (Mail-Ports direkt)
   127.0.0.1:3020│   :3010      │  127.0.0.1:3040                     │
          ┌──────┴─────┐ ┌──────┴─────┐ ┌──────┴───────────────┐  ┌─────┴──────────────┐
          │ Prepped     │ │ Sacré Coeur│ │ Prepped HQ (dieses   │  │ Stalwart (Mail)    │
          │ app, worker,│ │            │ │ Repo): hq-app,       │  │ IMAP/JMAP/SMTP,    │
          │ db          │ │            │ │ hq-worker, hq-db     │  │ eigener Container  │
          └──────┬──────┘ └────────────┘ └──┬───────────┬──────┘  └─────┬──────────────┘
                 │  Lese-Schnittstelle       │           │ JMAP + Verwaltungs-API
                 └──── 127.0.0.1:3020 ◄──────┘           └────────────────┘
                                             │
             ausgehend, je Dienst eigener Schlüssel: Google Kalender, Buffer, GitHub, Sentry, PostHog,
             Brevo (SMTP-Relay für ausgehende Mails), später Stripe (nur lesen)
```

- Gleicher Server wie prepped.at (Oracle Cloud Frankfurt, ARM, Ubuntu, Docker + Caddy), **eigene Container,
  eigene Datenbank, eigene Geheimnisse, eigene Backups, eigenes Auto-Update.**
- Ordner am Server: `~/prepped-hq`, Installationsname `prepped-hq` (`COMPOSE_PROJECT_NAME=prepped-hq`).
- Port der App nur auf `127.0.0.1:3040`. Der Eingang leitet `team.prepped.at` dorthin.

## Container

| Container | Aufgabe |
|---|---|
| `hq-app` | Next.js 16, Seiten und API, SSE-Echtzeit, MCP-Endpunkt `/mcp`. `HQ_ROLLE=web`. |
| `hq-worker` | gleiches Image, `HQ_ROLLE=worker`, kein Port: Zeitplan und Hintergrund-Jobs (Kalender-Sync, Buffer-Status, GitHub-Releases, Wochenbericht Mo 7:30, Fristen-Erinnerungen, Mail-Abholung per JMAP, Datenschutz-Fristen). |
| `hq-db` | PostgreSQL 17, nur internes Docker-Netz, Volume `hq-db-daten`. |
| `stalwart` | Mail-Server, eigener Ordner `mail/` mit eigener `docker-compose.yml` (siehe `docs/MAIL.md`). |

Volumes: `hq-db-daten`, `hq-dateien` (Anhänge aus Chat/Aufgaben/Postfach, Marken-Ordner), `stalwart-daten`.

Job-Steuerung wie in Prepped: Tabelle `job` in der HQ-Datenbank (`FOR UPDATE SKIP LOCKED`), Zeitplan im Worker.
Kein Redis, keine Queue-Software.

## Programm-Aufbau

```
app/
  (login)/anmelden, einladung/[token], passwort-vergessen
  (hq)/layout.tsx          Menü (3 Gruppen) + Kopfzeile + ⌘K-Suche + Benachrichtigungen
  (hq)/heute, chat, aufgaben, kalender, social, marke, postfach, meldungen, schulen, wissen,
       zahlen, server, ki, bericht, roadmap, umfragen, releases, foerderungen, nutzer, team
  api/gesund               Gesundheits-Check (für Auto-Update und Sentry-Uptime)
  api/echtzeit             SSE-Strom je angemeldeter Person
  api/dateien/[id]         Dateien aus hq-dateien, nur mit Recht
  mcp/                     MCP-Endpunkt (Streamable HTTP) + OAuth
components/                Bausteine: Seite, Kopfzeile, Tabelle, Panel, Dialog, Leerzustand, Filter, Tabs, Status
lib/
  db/schema.ts             Drizzle-Schema (alle Tabellen unten)
  auth.ts                  better-auth (Passwort, Passkey, TOTP, Sitzungen)
  rechte.ts                EINZIGE Stelle für Rechte: darf(konto, bereich, aktion)
  protokoll.ts             protokolliere(wer, was, ziel, art)
  echtzeit.ts              NOTIFY senden, SSE verteilen
  suche.ts                 Volltext über alle Bereiche
  prepped.ts               Client für die Lese-Schnittstelle von Prepped
  integrationen/           google-kalender.ts, buffer.ts, github.ts, sentry.ts, posthog.ts, stalwart.ts, brevo.ts
  jobs/                    Worker-Jobs
drizzle/                   Migrationen
scripts/                   deploy.sh, migrate.ts, owner-erstellen.ts, seed.ts
docker-compose.yml, Dockerfile, .env.example
```

## Anmeldung und Konten

- **better-auth** mit E-Mail + Passwort, **Passkey** und **TOTP-2FA**. 2FA ist **freiwillig** (Hinweis nach dem
  Login: „Richte 2FA ein“). Der Owner kann unter Team & Zugänge → Allgemein „2FA Pflicht für alle“ einschalten.
- Konten entstehen nur per **Einladung** (Link, gilt 7 Tage, Rolle und Bereiche festgelegt). Keine Selbst-Registrierung.
  Der erste Owner wird per Skript angelegt (`npm run owner:erstellen`).
- Externe Konten haben ein **Ablaufdatum** (z. B. Sarah bis 31.1.2027) und werden danach automatisch gesperrt.
- Sitzungen sind sichtbar und beendbar (Team & Zugänge → Sitzungen). „Diesem Gerät 30 Tage vertrauen“ beim 2FA-Schritt.
- Cookies nur für `team.prepped.at`, nie für `.prepped.at` (keine Vermischung mit Prepped).

## Rechte

- Rollen: **Owner, Admin, Entwicklung, Social Media, Support, Extern (eingeschränkt), Nur lesen** + eigene Rollen.
- Matrix **Bereich × Rolle** mit Stufe `voll | lesen | keins`. Bereiche = Menüpunkte (heute, chat, aufgaben, kalender,
  social, marke, postfach, meldungen, schulen, wissen, zahlen, server, ki, bericht, roadmap, umfragen, releases,
  foerderungen, nutzer, team).
- Sonderrechte (nur Owner, nicht übertragbar): Notfall-Einsicht, Konto in Prepped löschen/exportieren, Rollen ändern,
  2FA-Pflicht, erlaubte KIs festlegen.
- Externe sehen zusätzlich nur Objekte, die ihnen **zugewiesen** sind (z. B. Social-Posts mit Grafik-Auftrag an Sarah).
- `lib/rechte.ts` ist die einzige Stelle, an der entschieden wird. Jede Server-Action und jede API-Route ruft sie auf.
  Tests prüfen die Matrix für jede Rolle (Playwright: „Sarah sieht nur Social und Marken-Ordner“).

## Datenbank (eigene HQ-Datenbank, Drizzle)

Spalten sind die wichtigsten, nicht vollständig. Alle Tabellen haben `id` (uuid), `erstellt_am`, wo sinnvoll
`geaendert_am`. Volltext über eine `suchtext`-Spalte (`tsvector`, `german`) mit GIN-Index.

| Bereich | Tabelle | Zweck | Wichtige Spalten |
|---|---|---|---|
| Team | `konto` | Team-Mitglied, getrennt von Prepped-Konten | name, mail, rolle_id, zfa_an, passkey, bis, farbe, status |
| Team | `team_sitzung` | angemeldete Geräte | konto_id, geraet, ort_grob, zuletzt |
| Team | `rolle` | Owner, Admin, … und eigene | name, eigen, gesperrt |
| Team | `rolle_recht` | Matrix Bereich × Rolle | rolle_id, bereich, stufe (voll, lesen, keins) |
| Team | `einladung` | offene Einladungen | mail, rolle_id, bis, bereiche, token_hash, gesendet |
| Team | `zugang` | wer hat Zugang zu welchem Dienst (ohne Passwörter) | dienst, konto_id, rolle_dort, seit, bis, verwaltet_in, geprueft_am |
| Team | `einstellung` | Firmenname, Zeitzone, Arbeitszeit, 2FA-Pflicht | schluessel, wert_json |
| Team | `protokoll` | alle Admin-Aktionen, 1 Jahr | wer, was, ziel, art, zeit |
| Team | `benachrichtigung` | Glocke oben | konto_id, art, text, link, gelesen |
| Chat | `kanal` | Kanäle und DMs | name, art (kanal, dm), privat, archiviert, standard (Schlüssel der Standard-Kanäle) |
| Chat | `kanal_mitglied` | Mitgliedschaft | kanal_id, konto_id, gelesen_bis, meldungen (alle, erwaehnungen, stumm) |
| Chat | `nachricht` | Nachrichten und Thread-Antworten | kanal_id, autor_id, text, eltern_id, angeheftet, geloest, suchtext |
| Chat | `nachricht_reaktion` | Reaktionen | nachricht_id, konto_id, zeichen |
| Chat | `gespeichert` | gespeicherte Nachrichten | konto_id, nachricht_id |
| Chat | `anhang` | Dateien an Nachrichten (Datei selbst im Volume `hq-dateien`) | nachricht_id, kanal_id, hochgeladen_von, name, mime, groesse, pfad |
| Aufgaben | `projekt` | z. B. Matura 2027 | name, farbe, status |
| Aufgaben | `aufgabe` | PRE-Aufgaben | nummer (PRE-…, ab 100), titel, beschreibung, projekt_id, kanal_id, zustaendig_id, prio, status, frist (Datum), quelle, quelle_id, eltern_id, erstellt_von, geaendert_von, geaendert_am, letzte_aenderung, erledigt_am |
| Aufgaben | `aufgabe_kommentar` | Kommentare und Verlauf | aufgabe_id, autor_id, text, system (automatischer Eintrag) |
| Aufgaben | `aufgabe_gesehen` | „Neu für dich“ | aufgabe_id, konto_id, gesehen_am |
| Kalender | `termin` | Spiegel der Google-Termine + HQ-eigene | quelle (hq/google), google_id, ersteller_id, titel, start, ende, ganztag, ebene, notiz, wiederholung, erinnerung_min; dazu `termin_teilnehmer`, `termin_erinnerung`, `google_loeschung` (Stand Etappe 5) |
| Kalender | `google_verbindung` | OAuth-Token je Person (verschlüsselt mit `HQ_VERSCHLUESSELUNG_SCHLUESSEL`) | konto_id, kalender_id, google_mail, token_enc, sync_stand, letzter_sync, fehler |
| Social | `social_post` | geplante Posts mit Freigabe | titel, text, format, status, zust_id, grafik_von, freigabe_von, geplant_fuer, aufgabe_id |
| Social | `social_kanal_post` | Post je Kanal | post_id, kanal (instagram, tiktok, linkedin, youtube), buffer_id, status, kennzahlen_json |
| Social | `social_idee` | Ideen mit Stimmen | titel, autor_id, stimmen |
| Marke | `marken_datei` | Logos, Vorlagen, Fotos | pfad, name, art, lizenz, freigabe, version, hochgeladen_von, groesse |
| Wissen | `wissen_seite` | Seiten | titel, pfad, bereich, sichtbar_fuer, inhalt_md, suchtext |
| Wissen | `wissen_version` | jede Fassung | seite_id, autor_id, inhalt_md, zeit |
| Wissen | `wissen_kommentar` | Kommentare | seite_id, autor_id, text |
| Postfach | `postfach_adresse` | Adressen @prepped.at | adresse, art (persönlich, team, alias), stalwart_id, brevo_absender, signatur_html, weiterleitung |
| Postfach | `postfach_zugriff` | wer sieht welche Adresse | adresse_id, konto_id |
| Postfach | `postfach_gespraech` | ein Fall: Mail, Feedback, Meldung, Wunsch | quelle, adresse_id, betreff, kategorie, prio, zust_id, status, prepped_konto_ref |
| Postfach | `postfach_nachricht` | einzelne Mails und Antworten | gespraech_id, richtung, message_id, jmap_id, von, an, text, html, intern |
| Postfach | `antwort_vorlage` | Textbausteine | titel, text |
| Schulen | `schule_kontakt` | Schul-CRM | prepped_schule_id, schul_anfrage_id, name, ort, schulform, bundesland, kontakt_mail, status, zust_id, naechster_schritt, faellig |
| Schulen | `schule_verlauf` | Anrufe, Mails, Notizen | schule_kontakt_id, art, text, autor_id, zeit |
| Fristen | `frist` | Fristen mit Erinnerung | titel, datum, art, zust_id, erinnern_tage, erledigt |
| Fristen | `foerderung` | Anträge (aws, FFG …) | stelle, programm, betrag, status, frist_id, unterlagen_json, notizen |
| Roadmap | `roadmap_thema` | Themen nach Zeitraum | titel, zeitraum, status |
| Roadmap | `wunsch` | Nutzerwünsche (anonym) | text, rolle, quelle, stimmen, status, thema_id, aufgabe_id, begruendung |
| Releases | `release_notiz` | eine Zeile je Änderung aus GitHub (PR oder Tag), Stand Etappe 10 | quelle_id, nummer, titel, bereich, text_md, oeffentlich, gepostet_chat_am, social_post_id |
| Bericht | `wochenbericht` | Mo 7:30 | kw, jahr, von, bis, inhalt_md, zahlen_json (nur Summen), kommentar, ausgeblendet_json, status (entwurf, geprueft, gesendet) |
| KI | `ki_verbindung` | verbundene KIs je Person | konto_id, ki (claude, chatgpt, andere), client_id, name, zuletzt, gesperrt, getrennt_am |
| KI | `ki_client`, `ki_code`, `ki_token`, `ki_person` | OAuth-Clients, einmalige Codes (Hash), Zugriffs- und Refresh-Tokens (Hash), je Person „Zugang entzogen“ und eigene Einschränkungen | siehe `lib/db/schema-ki.ts` |
| KI | `ki_recht` | Rechte je Rolle für KIs | rolle_id, bereich, stufe (entwurf, lesen, keins) |
| KI | `ki_aktion` | Protokoll + Bestätigungen | verbindung_id, was, ziel, braucht_bestaetigung, bestaetigt_von |
| Technik | `job` | Hintergrund-Jobs | art, daten_json, status, versuche, laeuft_ab |

Nicht in der HQ-Datenbank: Schülerkonten, Lernseiten, Tutor-Chats, Uploads, Schulen/Klassen der Lernplattform,
Umfrage-Antworten, Meldungen selbst. Die bleiben in Prepped und werden über die Schnittstelle gelesen.

## Lese-Schnittstelle zu Prepped

Wird **im Prepped-Repo** gebaut (eigener PR dort, Etappe 6 im Plan).

**Mehrere Installationen (Etappe 15b):** Dieselbe Schnittstelle gibt es in jeder Prepped-Installation (prepped.at, Sacré Coeur …), je mit eigener Datenbank und
eigenem Schlüssel. Die Liste steht in `lib/integrationen/installationen.ts`, die aktive Installation gilt über einen Kontext (Standard „prepped“); was das HQ aus
einer Installation speichert (Zwischenspeicher, Meldungs-Verweise, Schul-CRM, Wünsche, Fristen, Alarme, Notfall-Einsicht), trägt ihre Kennung in der Spalte `installation`.

- Routen unter `/api/intern/hq/…` in Prepped. Der Eingang sperrt `/api/intern/*` schon heute von außen; das HQ ruft
  direkt `http://127.0.0.1:3020` auf (gleicher Server). Zusätzlich Schlüssel im Header `Authorization: Bearer …`,
  ausgestellt und sperrbar in Prepped unter Admin → Sicherheit. Jeder Zugriff steht im Prepped-Protokoll.
- **Lesen:** Kennzahlen (Konten, aktiv heute, Registrierungen, Lernseiten, KI-Kosten je Funktion und Tag, Fehlerrate),
  Konten-Basisdaten (Suche, Rolle, Altersgruppe, Schule, Status, Plan, zuletzt aktiv – ohne Inhalte), Schul-Anfragen
  (`schul_anfrage`), Schul-Zugänge (Summen je Schule), Meldungen, Feedback und Wünsche (anonymisiert), Umfragen und
  Ergebnisse, Datenschutz-Anfragen, Server-Status (Datenbank, Mail, KI, Backup, Jobs, Schalter).
- **Schmale Aktions-Schnittstelle** (auch in Prepped, jede Aktion protokolliert, jede einzeln freigeschaltet):
  Passwort-Link schicken, Konto sperren/entsperren, Tutor-Limit ändern, Meldung entscheiden (freigeben, ausblenden,
  löschen mit Grund), Umfrage anlegen/pausieren/beenden, Benachrichtigung an Konten (Wunsch live), Störungsbanner,
  Schul-Zugang verlängern, Notfall-Einsicht (nur Owner, Grund, befristet). Export und Löschung von Konten erst in einer
  späteren Etappe; bis dahin Knopf „Im Prepped-Admin öffnen“.
- Das HQ speichert von Prepped nur IDs als Verweis (`prepped_konto_ref`, `prepped_schule_id`, `schul_anfrage_id`),
  keine Kopien von Personendaten. Kennzahlen dürfen als Summen zwischengespeichert werden.

## Echtzeit

- Jede Änderung, die andere sehen sollen (neue Nachricht, Aufgabe verschoben, Benachrichtigung), sendet
  `NOTIFY hq, '<json>'` mit Bereich, ID und Empfänger.
- `api/echtzeit` hält pro Browser eine SSE-Verbindung, ein `LISTEN` pro App-Prozess verteilt an alle offenen Ströme und
  filtert nach Rechten. Bei Verbindungsabbruch holt der Browser den Stand neu (kein Nachrichtenverlust).
- Tippen-Anzeige und Online-Punkte ebenfalls über SSE, ohne Datenbank.

## Integrationen

| Dienst | Wofür | Zugang |
|---|---|---|
| Google Kalender | Termine lesen und anlegen, je Person | OAuth je Person, Token verschlüsselt in `google_verbindung` |
| Buffer | Social-Posts planen und Status lesen | API-Schlüssel (Alex). Aktuelle Buffer-API beim Bau prüfen. |
| GitHub | Releases, PRs, Tags von `PuffyBooy/Prepped` | Fine-grained Token, nur lesen |
| Sentry | Fehler Top 5, Uptime | Auth-Token, nur lesen |
| PostHog (EU) | Trichter, Kohorten, Nutzung | Personal API Key, nur lesen; nur Summen |
| Stalwart | Postfächer, Adressen, Aliasse, Mails | JMAP + Verwaltungs-API, Admin-Token |
| Brevo | ausgehende Mails (SMTP-Relay), Absender anlegen | SMTP-Zugang + API-Schlüssel |
| Stripe | ab 1.9.2027 Abo-Zahlen | Restricted Key, nur lesen |

Alle Schlüssel nur in `.env` am Server. Fehlt ein Schlüssel, zeigt die Seite einen ruhigen Hinweis
(„Buffer ist noch nicht verbunden“) statt eines Fehlers.

## KI verbinden (MCP)

- Endpunkt `https://team.prepped.at/mcp` (Streamable HTTP) mit **OAuth 2.1**, angemeldet wird mit dem HQ-Konto.
  Der OAuth-Server ist selbst gebaut (Dynamic Client Registration, Code + PKCE S256, Refresh mit Rotation, Widerruf), alle Tokens und
  Codes liegen nur als Hash in der Datenbank (Stand Etappe 11, Begründung in `docs/PLAN.md`). Code in `lib/ki/`, Routen `app/mcp`,
  `app/oauth/*`, `app/.well-known/*`.
- Werkzeuge je Bereich (z. B. `aufgaben_suchen`, `aufgabe_entwerfen`, `chat_lesen`, `postfach_entwurf`, `zahlen_lesen`).
  Eine KI bekommt **nie mehr Rechte als die Rolle** ihrer Person, zusätzlich eingeschränkt durch `ki_recht`.
- Stufe „Entwurf“: KI legt Entwürfe an, ein Mensch bestätigt. Senden nach außen (Mail, Post) immer mit Bestätigung,
  fest und nicht abschaltbar. Jede Aktion in `ki_aktion` und im Protokoll.
- Keine Schülerinhalte, keine Passwörter, keine personenbezogenen Prepped-Daten über MCP. Zahlen nur als Summen.

## Dateien

- Upload in `hq-dateien` (Volume), Pfad nach Bereich und Datum, Dateiname zufällig. Auslieferung nur über
  `api/dateien/[id]` mit Rechte-Prüfung.
- Grenze 50 MB je Datei, Bilder bekommen eine Vorschau.

## Betrieb

- `docker-compose.yml` im Stil von Prepped (Protokoll-Rotation, Healthchecks, `restart: unless-stopped`).
- **Eingang:** `team.prepped.at` muss im gemeinsamen Eingang ankommen. Dafür im Prepped-Repo `team` zu den festen
  Subdomains in `app/api/intern/tls-erlaubt/route.ts` hinzufügen und im `eingang/Caddyfile` einen Block
  `team.prepped.at → 127.0.0.1:3040` anlegen (eigener PR in Prepped, Etappe 0).
- **Auto-Update** wie Prepped: GitHub Actions bauen das Image (`ghcr.io/puffybooy/prepped-hq`, ARM), der Server prüft
  alle 2 Minuten, zieht es nach grünen Tests, macht vorher ein Backup, tauscht den Container, prüft `/api/gesund`,
  sonst zurück.
- **Backups:** jede Nacht 03:30 `pg_dump` (verschlüsselt) + `hq-dateien`, 14 Nächte; vor jedem Update ein Stand;
  Kopie an denselben Offsite-Ort wie Prepped.
- **Überwachung:** Sentry (eigenes Projekt `prepped-hq`) für Fehler, Uptime-Monitor auf `/api/gesund`. Umsetzung: `lib/fehler/melden.ts` (kleiner Sender ohne SDK, säubert Meldungen, nichts aus Mails/Chats/Zugängen), `instrumentation.ts` für Server, `scripts/worker.ts` für den Worker; an mit `HQ_SENTRY_DSN`.

## Umgebungsvariablen (`.env.example`, ohne Werte)

```
COMPOSE_PROJECT_NAME=prepped-hq
APP_PORT=3040
HQ_URL=https://team.prepped.at
DATABASE_URL=
POSTGRES_PASSWORD=
BETTER_AUTH_SECRET=
HQ_VERSCHLUESSELUNG_SCHLUESSEL=
PREPPED_INTERN_URL=http://127.0.0.1:3020
PREPPED_HQ_SCHLUESSEL=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
BUFFER_TOKEN=
BUFFER_ORGANISATION=   # Buffer-Organisations-ID, für Bilder und Videos
GITHUB_TOKEN=
SENTRY_DSN=
HQ_SENTRY_DSN=      # Fehler des HQ selbst (Projekt prepped-hq), lib/fehler/melden.ts
SENTRY_AUTH_TOKEN=
POSTHOG_PROJEKT_ID=
POSTHOG_API_KEY=
STALWART_URL=http://127.0.0.1:8080
STALWART_ADMIN_TOKEN=
BREVO_SMTP_USER=
BREVO_SMTP_PASSWORT=
BREVO_API_KEY=
```

## Anbindung an Prepped (Etappe 6)

Vertrag und Regeln: `docs/PREPPED-SCHNITTSTELLE.md`. Eigene Tabellen im HQ (`lib/db/schema-prepped.ts`):
`kennzahl_speicher`, `zahlen_grenze`, `prepped_alarm`, `notfall_einsicht`, `dsgvo_frist`. Umgebung: `PREPPED_INTERN_URL`,
`PREPPED_HQ_SCHLUESSEL`, `PREPPED_ADMIN_URL`, `SENTRY_*`, `POSTHOG_*`, `HQ_BACKUPS`. Ohne Schlüssel zeigt das HQ „Prepped nicht verbunden“.
