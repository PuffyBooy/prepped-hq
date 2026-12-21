---
titel: Architektur: Rechte, Datenbank, Echtzeit und KI-Anbindung
bereich: technik
---
# Architektur: Rechte, Datenbank, Echtzeit und KI-Anbindung

Zusammenfassung des zweiten Teils von `docs/ARCHITEKTUR.md` im HQ-Repo.

## Anmeldung und Konten

- E-Mail und Passwort, Passkey und TOTP-2FA. 2FA ist freiwillig; der Owner kann „2FA Pflicht für alle“ einschalten.
- Konten entstehen nur per **Einladung** (Link 7 Tage gültig, Rolle und Bereiche festgelegt). Der erste Owner entsteht per Skript.
- Externe Konten haben ein Ablaufdatum und werden danach automatisch gesperrt.
- Sitzungen sind sichtbar und beendbar. Cookies gelten nur für `team.prepped.at`, nie für `.prepped.at`.

## Rechte

- Rollen: Owner, Admin, Entwicklung, Social Media, Support, Extern (eingeschränkt), Nur lesen, dazu eigene Rollen.
- Matrix **Bereich x Rolle** mit den Stufen voll, lesen, keins. Bereiche entsprechen den Menüpunkten (heute, chat, aufgaben, kalender, social, marke, postfach, meldungen, schulen, wissen, zahlen, server, ki, bericht, roadmap, umfragen, releases, foerderungen, nutzer, team).
- Sonderrechte nur für den Owner und nicht übertragbar: Notfall-Einsicht, Konto in Prepped löschen oder exportieren, Rollen ändern, 2FA-Pflicht, erlaubte KIs festlegen.
- Externe sehen zusätzlich nur zugewiesene Objekte.
- `lib/rechte.ts` ist die **einzige** Stelle für Entscheidungen. Jede Server-Action und jede API-Route ruft sie auf. Ausblenden im Menü reicht nie.

## Datenbank

Eigene HQ-Datenbank mit Drizzle. Alle Tabellen haben `id` und `erstellt_am`, Volltext über eine `suchtext`-Spalte mit GIN-Index. Gruppen der Tabellen:

| Bereich | Inhalt |
|---|---|
| Team | Konten, Sitzungen, Rollen und Rechte, Einladungen, Zugänge (ohne Passwörter), Einstellungen, Protokoll, Benachrichtigungen |
| Chat | Kanäle, Mitglieder, Nachrichten, Reaktionen, gespeicherte Nachrichten, Anhänge |
| Aufgaben | Projekte, Aufgaben (Nummer ab PRE-100), Kommentare, „Neu für dich“ |
| Kalender, Fristen | Termine (Spiegel von Google plus eigene), Verbindungen, Fristen, Förderungen |
| Social, Marke | Posts je Kanal, Ideen, Marken-Dateien |
| Wissen | Seiten, Versionen, Kommentare |
| Postfach | Adressen, Zugriffe, Gespräche, Nachrichten, Vorlagen |
| Schulen, Roadmap | Schul-CRM mit Verlauf, Roadmap-Themen, Wünsche |
| Releases, Bericht | Release-Notizen, Wochenberichte |
| KI | Verbindungen, OAuth-Clients, Codes und Tokens (nur Hash), Rechte je Rolle, Aktionsprotokoll |
| Technik | Hintergrund-Jobs |

**Nicht** in der HQ-Datenbank: Schülerkonten, Lernseiten, Tutor-Chats, Uploads, Umfrage-Antworten, Meldungen selbst. Sie bleiben in Prepped und werden über die Schnittstelle gelesen. Das HQ speichert nur Verweis-IDs.

## Echtzeit

- Änderungen, die andere sehen sollen, senden `NOTIFY` mit Bereich, ID und Empfänger.
- Pro Browser gibt es einen Server-Sent-Events-Strom. Ein `LISTEN` je App-Prozess verteilt an alle offenen Ströme und filtert nach Rechten.
- Bei Verbindungsabbruch holt der Browser den Stand neu, es geht keine Nachricht verloren. Tippen-Anzeige und Online-Punkte laufen ohne Datenbank.

## KI verbinden (MCP)

- Endpunkt `/mcp` (Streamable HTTP) mit OAuth 2.1, Anmeldung mit dem HQ-Konto. Der OAuth-Server ist selbst gebaut (Client-Registrierung, Code mit PKCE, Erneuerung mit Rotation, Widerruf). Tokens und Codes liegen nur als Hash in der Datenbank.
- Werkzeuge je Bereich. Eine KI bekommt nie mehr Rechte als die Rolle ihrer Person, zusätzlich eingeschränkt durch die KI-Rechte der Rolle.
- Stufe „Entwurf“: Die KI legt Entwürfe an, ein Mensch bestätigt. Senden nach außen (Mail, Post) gibt es nicht. Jede Aktion steht im KI-Protokoll und im allgemeinen Protokoll.
- **Etappe 15 (21.12.2026):** schreibende Werkzeuge mit je drei Einstellungen pro Aktion und Person: automatisch (sofort, mit „Rückgängig“), fragen (Entwurf) oder aus. Start überall „fragen“. Pause durch den Owner und eine Bremse von 30 Aktionen pro Stunde. Nach außen, Löschen, Rollen und Zugänge gibt es weiterhin kein Werkzeug.
- Keine Schülerinhalte, keine Passwörter, keine personenbezogenen Prepped-Daten über MCP. Zahlen nur als Summen.
