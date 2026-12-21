---
titel: Schnittstelle zwischen HQ und Prepped
bereich: technik
---
# Schnittstelle zwischen HQ und Prepped

Zusammenfassung von `docs/PREPPED-SCHNITTSTELLE.md` (HQ, Vertrag Version 2) und `docs/hq-schnittstelle.md` (Prepped-Repo). Verbindlich sind die Zod-Schemas in `lib/prepped-vertrag.ts` im HQ; bei Widerspruch gilt der Code.

## Grundregeln

- Alle Routen liegen unter `/api/intern/hq/…` in Prepped. Der gemeinsame Eingang sperrt `/api/intern/*` von außen. Das HQ ruft **am Eingang vorbei** direkt auf dem Server auf.
- Anmeldung mit einem Schlüssel im Bearer-Header. Der Schlüssel wird in Prepped unter Admin → Sicherheit ausgestellt und gesperrt (große Aktion mit Pflicht-2FA). In Prepped liegt nur der Hash. Falsch, fehlend oder gesperrt: 401 ohne Hinweis. Sperren wirkt beim nächsten Aufruf.
- Jeder Zugriff steht im Prepped-Protokoll. Zusätzliche Kopfzeilen nennen Akteur, Rolle, Anfrage-ID (Schutz gegen Doppelausführung) und Vertragsversion.
- Antwort: `{ stand, daten }` oder `{ fehler: { code, text } }`. Das HQ prüft jede Antwort gegen das Schema und entfernt unbekannte Felder.
- Zeitlimit 8 Sekunden (Heute-Seite 2 Sekunden). Sonst zeigt das HQ den letzten Stand mit Zeit oder „Prepped nicht erreichbar“.

## Lesen

| Pfad | Inhalt |
|---|---|
| Kennzahlen | Konten, aktive Nutzer (Tag, Woche, Monat), Nordstern-Wert, Retention, Lernseiten, Übungen, KI-Kosten, Fehlerrate, offene Schul-Anfragen |
| KI-Kosten | je Funktion und Tag, Trend, Fehlerrate |
| Server | Installationen, Auslastung, Container, Updates, Backups |
| Konten | Basisdaten ohne Mail und ohne Namen: Benutzername, öffentliche Nummer, Rolle, Altersgruppe, Status, Schule, Plan, Zeitpunkte |
| Datenschutz-Anfragen | Art, Eingang, Status, Verweise; die Frist (Eingang plus 30 Tage) rechnet das HQ |
| Version 2: Meldungen, Schul-Anfragen, Schul-Zugänge, Wünsche, Umfragen | nur Nummer, Art, Grund, Rolle, Schule, Zeit, Status; Wünsche anonym; **nie der gemeldete Inhalt** |

## Aktionen

Jede Aktion wird in Prepped einzeln freigeschaltet und mit Grund protokolliert; das HQ prüft Rolle und Bestätigung vorher.

- Passwort-Link senden (Owner, Admin, Support).
- Konto sperren und entsperren, Tutor-Limit ändern (nur Owner).
- Notfall-Einsicht starten und beenden (nur Owner, Pflicht-Grund, befristet). Das HQ zeigt auch dann keine Inhalte, sondern nur den Verweis in den Prepped-Admin.
- Version 2: Meldung entscheiden, Schul-Zugang verlängern (Obergrenze 31.8.2028), Wunsch live melden, Umfrage anlegen und Status ändern.

## Datenschutz-Regeln (nie brechen)

- Keine Lernseiten, Tutor-Chats oder Uploads. Das Schema hat dafür keine Felder.
- Unter 14 (`u14`): Nutzungsdaten immer `null`. Als `ab14` gilt nur, wer „mindestens 14“ bestätigt hat; „noch nicht gefragt“ zählt als unter 14.
- Wünsche stammen nur von Lehrkräften oder bestätigt Über-14-Jährigen und sind anonym.
- Umfragen: Prepped prüft selbst Alter (mindestens 14), Zustimmung und die Regeln (anonym, 12 Monate Aufbewahrung, eine Umfrage je Person in 14 Tagen).
- Das HQ speichert nur Verweis-IDs, keine Kopien von Personendaten.

## Was nicht über diese Schnittstelle kommt

- Sentry (Top-5-Fehler) und PostHog (Trichter, nur Summen, nie unter 14) werden direkt und schreibgeschützt gelesen. Die Ereignisnamen im Trichter sind eine Annahme und müssen mit Prepped abgestimmt werden.
- Das HQ selbst liefert Datenbank-Antwortzeit, gescheiterte Jobs und den Backup-Stand.

## Technik in Prepped

- Prepped schaltet bei dieser Route Login-Cookie und IP-Bremse aus und lässt nur Aufrufe vom Server zu (öffentliche Adresse in den Weiterleitungs-Kopfzeilen führt zu 404).
- Läuft das HQ im Container, muss die interne Prepped-Adresse auf den Server im Docker-Netz zeigen. Prüfung: Ein Aufruf ohne Schlüssel soll 401 liefern; 404 heißt, die Anfrage kam über den Eingang.
- Stand: HQ ist gegen einen Mock getestet. Der PR im Prepped-Repo und echte Daten sind der Haken bei Etappe 6 und 8.
