---
titel: Datenschutz im HQ: Daten, Speicherdauer und Datenflüsse
bereich: firma
---
# Datenschutz im HQ: Daten, Speicherdauer und Datenflüsse

Zusammenfassung von `docs/DATENSCHUTZ.md` im HQ-Repo (Stand 20.12.2026). **Entwurf, keine Rechtsberatung und nicht juristisch geprüft.** Die Zahlen stammen aus dem Code.

## Zwei getrennte Welten

- **Prepped** (prepped.at) hat die Konten der Schüler:innen, viele davon minderjährig. Dort liegen Lernseiten, Tutor-Chats und Uploads. Das ist die sensible Welt.
- **Das HQ** (team.prepped.at) ist die interne Plattform mit eigener Datenbank, eigenen Konten und eigenem Login. Ein Prepped-Konto öffnet das HQ nicht und umgekehrt.
- Aus Prepped kommen nur Zahlen, Konten-Basisdaten, Schul-Anfragen, Meldungen ohne Inhalt und Wünsche. Lernseiten, Tutor-Chats und Uploads sind im HQ **nie** sichtbar, einzige Ausnahme ist die Notfall-Einsicht.

## Was das HQ speichert und wie lange

| Was | Dauer |
|---|---|
| Team-Konten (Passwort nur als Hash, 2FA-Schlüssel verschlüsselt) | solange das Konto besteht; Externe werden am Ablaufdatum gesperrt |
| Sitzungen | 14 Tage Gültigkeit, täglicher Aufräum-Job |
| Einladungen | Link 7 Tage gültig |
| Protokoll der Admin-Aktionen | **12 Monate**, dann automatisch gelöscht |
| Anmelde-Bremse (IP und Zeitpunkt) | 24 Stunden |
| Chat (Nachrichten, Threads, Dateien bis 50 MB) | bis zum Löschen, keine automatische Löschung (offen) |
| Aufgaben, Projekte, Kalender, Fristen | bis zum Löschen |
| Postfach (Gespräche und Mails) | erledigte Gespräche **24 Monate**, offene bleiben |
| Social Media, Marken-Ordner, Wissen | bis zum Löschen |
| Prepped-Zahlen | nur zwischengespeicherte Summen, nie Personen |
| Prepped-Nutzer | keine Kopie, nur Verweis-IDs; Basisdaten werden live gelesen |
| Notfall-Einsicht | Teil des Protokolls (12 Monate), zusätzlich bei Prepped protokolliert |
| Datenschutz-Anfragen | Verweis und Fristen (30 Tage) bis erledigt |
| KI-Verbindungen und KI-Protokoll | Zugriff 60 Minuten, Erneuerung 30 Tage; Protokoll 12 Monate, nie mit Mail- oder Chat-Inhalten |
| KI-Entwürfe | unentschiedene verfallen nach 14 Tagen |
| Zugänge | nur eine Liste (Dienst, Rolle dort, seit, bis), **keine Passwörter** |
| Backups | 14 Nächte am Server, verschlüsselt; Dauer der Offsite-Kopie noch offen |

Bewusst **nicht** gespeichert: Passwörter fremder Dienste, Lernseiten, Tutor-Chats und Uploads von Schüler:innen, Nutzungsdaten von Personen unter 14, Kopien von Prepped-Personendaten, Inhalte von Meldungen.

Private Kanäle und Direktnachrichten sehen weder Owner noch Admin ohne Mitgliedschaft. Mails von Eltern und Schulen enthalten Personendaten; die persönliche Adresse des Gründers sieht nur der Owner.

## Datenflüsse nach außen

Das HQ sendet nach außen nur nach Bestätigung durch einen Menschen und protokolliert es.

| Dienst | Wofür | Daten |
|---|---|---|
| Brevo (Relay) | ausgehende Mails: Einladungen, Passwort-Links, Antworten, Wochenbericht | Empfänger, Betreff, Text (Brevo ist Auftragsverarbeiter) |
| Stalwart (eigener Server) | Postfächer | Mails, kein Fremddienst |
| Google Kalender | Termin-Abgleich je Person | Titel und Zeiten, nie Gäste |
| Buffer | Social-Posts planen | nur Text und Hashtags |
| GitHub | Releases lesen | nur Lesen |
| Sentry, PostHog (EU) | Fehler und Trichter lesen | nur Summen; PostHog in Prepped nur mit Zustimmung und nie unter 14 |

Das HQ hat **keine eingebaute KI** und ruft von sich aus nie Anthropic, OpenAI oder Ähnliche auf.

## Sicherheitsmaßnahmen (Auszug)

- Passwort mindestens 12 Zeichen, Passkey, TOTP-2FA (Pflicht vom Owner einschaltbar), Bremse gegen Raten.
- Einladungen statt Selbst-Registrierung, Externe mit Ablaufdatum, Sitzungen sichtbar und beendbar.
- Nur HTTPS, Datenbank ohne offenen Port, Geheimnisse nur in `.env`, Zugangsdaten verschlüsselt, Backups verschlüsselt und auf Wiederherstellung geprüft.
- Die Handy-App speichert nichts Inhaltliches, nur eine Offline-Hinweisseite.
- Barrierefreiheit wird mit axe in jedem CI-Lauf geprüft.

Weiter: „Datenschutz im HQ: Rollen, Notfall-Einsicht, KI und offene Punkte“.
