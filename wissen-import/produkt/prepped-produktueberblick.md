---
titel: Prepped: Produktüberblick
bereich: produkt
---
# Prepped: Produktüberblick

Zusammenfassung der README des Prepped-Repos (Stand Dezember 2026). Prepped ist eine Lernplattform für Schüler:innen und Lehrkräfte in Österreich, gebaut nach dem Schulalltag: Schularbeit, Test, Matura. Sie läuft auf prepped.at und als eigene Installation für einzelne Schulen (erste Schule: Sacré Coeur Wien).

Kernsatz auf der Website: „Schularbeit am Freitag? Passt.“

## Was Prepped besonders macht

- **Eigener Stoff statt Lehrbuch:** Fotos von Mitschriften, PDF, Word, PowerPoint, GoodNotes, Videos oder Text werden zu Lernseite, Lernkarten und Übungen (Übungen und Probeschularbeit mit Plus).
- **Ein Tutor, der nicht die Hausübung macht:** Er kennt den Stoff und den geöffneten Abschnitt, gibt zuerst Tipps, prüft Fotos von Rechenwegen und kann Werkzeuge nutzen (offene Beispiele, Fehlerheft lesen, Übungen bauen, nächste Prüfung nachschlagen, Graphen zeichnen, Websuche mit Tageslimit). Abgehakt wird erst nach Bestätigung.
- **„Bin ich bereit?“ als Hauptfrage:** Jede Prüfung bekommt Checkliste und Lernplan bis zum Tag. „Heute“ zeigt, was als Nächstes dran ist.
- **Gebaut für Österreich:** Schularbeit, Notenschlüssel und Notenrechner, SRDP-Schreibweise in Mathematik, Matura-Schienen (AHS und BHS, Deutsch, Englisch, Latein, mündlich) und eine Schulsuche auf Basis amtlicher Daten.
- **Datenschutz als Standard:** keine externen Schriften oder Skripte, KI nur nach Einwilligung, unter 14 mit Zustimmung der Eltern, soziale Funktionen zuerst aus, Tutor-Chats nur für die Person selbst sichtbar. Anmeldung per Einmal-Code oder Passkey.

## Funktionen nach Gruppen

- **Schüler:innen:** Heute-Seite, Prüfungen mit Checkliste und Kalender-Abo, Lernseiten, Lernkarten mit Leitner-Box, Übungen mit zufälligen Zahlen, Probeschularbeit mit ungefährer Note, Fehlerheft, Matura-Training, Tutor, Latein-Trainer, Formelsammlung, Podcast-Fassungen, Schnellsuche, Rundgang, hell und dunkel, installierbar am Handy.
- **Lehrkräfte:** Klassen und Kurse mit Codes und Einladungslinks, Arbeitsblätter mit Frist und Bestehensgrenze, Abgaben und Rückmeldungen, Schreibaufgaben mit KI-Bewertung, **Baukasten** (Stoff hochladen, KI schlägt Seiten vor, Seite mit einem Klick verbessern), Medienbibliothek, Prüfungsplan, monatliches KI-Budget je Lehrkraft.
- **Schulen und Admins:** eigene Installation je Schule mit eigener Datenbank, Marke und Registrierungsregeln; Admin-Zentrum (Fächer, Klassen, Kurse, Personen, Prüfungen, Posteingang, Pläne und Codes, KI-Einstellungen, Rechtstexte); Funktionsschalter mit Testgruppe; Überwachung mit Alarmen, Sentry, Protokoll und Monatsbericht; Updates ohne Ausfall mit Rückweg; nächtliche Backups; Testsystem mit anonymisierten Daten.
- **In Erprobung (zuerst für die Testgruppe):** Lerngruppen mit KI-Lernpaket, Challenges und Ranglisten, Teilen mit Parallelklassen, gemeinsamer Prüfungskalender, Vokabel- und Verbtrainer, Notenrechner, Tagesziele.

## Technik in einer Tabelle

| Bereich | Eingesetzt |
|---|---|
| App | Next.js 16, React 19, TypeScript 5 |
| Laufzeit | Node.js 22+ |
| Datenbank | PostgreSQL 17 mit Drizzle, über 60 Migrationen |
| Anmeldung | Better Auth: Einmal-Code, Passwort (argon2id), Passkeys, optional 2FA |
| KI | Anthropic (Claude) mit Werkzeugen, Websuche und Batch-API; optional ElevenLabs für Audio |
| Editor | Puck-Seitenbaukasten und Tiptap, rund 38 Bausteine |
| Mathe | KaTeX selbst gehostet |
| Überwachung | Sentry (nur wenn konfiguriert) |
| Server | Caddy mit Let’s Encrypt, gemeinsamer Eingang für mehrere Installationen |
| Betrieb | Docker Compose: App, Worker, PostgreSQL; Umschalten ohne Ausfall; Image von GitHub |
| Tests | über 120 Playwright-Browsertests, GitHub Actions, Dependabot |

Der Code ist öffentlich einsehbar, aber nicht Open Source. Weiterführend: „Prepped: Server, Auto-Update und Backups“, „Prepped: Technische Sicherheit im Überblick“, „Bericht: Product Audit vom 16.12.2026“.
