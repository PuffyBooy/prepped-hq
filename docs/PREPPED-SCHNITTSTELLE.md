# Schnittstelle HQ ⇄ Prepped (Vertrag, Version 2)

Das ist der Vertrag für den **Prepped-PR** (Etappe 6, Repo `PuffyBooy/Prepped`). Das HQ ist fertig und gegen einen **Mock**
getestet, der diesen Vertrag nachbaut (`test/prepped-mock.ts`). Gegen ein echtes Prepped wurde **nichts** geprüft.

**Einzige Quelle für die Formen:** `lib/prepped-vertrag.ts` (Zod-Schemas). Dieses Dokument erklärt sie nur; bei Widerspruch gilt der
Code. Das HQ prüft jede Antwort mit diesen Schemas: Eine Antwort, die nicht passt, wird verworfen („Die Antwort von Prepped passt nicht zum
vereinbarten Format“). **Felder, die nicht im Schema stehen, entfernt das HQ.** Es gibt bewusst keine Felder für Lernseiten, Tutor-Chats,
Uploads oder Mail-Adressen.

## Grundregeln

- Alle Routen unter `/api/intern/hq/…` in Prepped. Der Eingang sperrt `/api/intern/*` von außen; das HQ ruft intern auf
  (`PREPPED_INTERN_URL`, Standard `http://127.0.0.1:3020`).
- **Schlüssel:** `Authorization: Bearer <Schlüssel>`. Ausgestellt und sperrbar in Prepped unter Admin → Sicherheit, im HQ als
  `PREPPED_HQ_SCHLUESSEL` in der `.env`. Fehlt oder stimmt er nicht: **401**, Eintrag im Prepped-Protokoll, keine Daten. Der Schlüssel steht
  nie in einer Antwort, einem Fehlertext oder einem HQ-Protokoll.
- **Weitere Kopfzeilen** bei jedem Aufruf (nur fürs Prepped-Protokoll, Prepped entscheidet nicht danach):
  `x-hq-akteur` (HQ-Konto-ID der Person, bei Hintergrund-Jobs `hq-worker`), `x-hq-rolle` (URL-kodiert, z. B. `Support`),
  `x-hq-anfrage` (Zufalls-UUID je Aufruf, bei Aktionen zugleich Schutz gegen Doppelausführung), `x-hq-vertrag` (`1`).
- **Jeder Zugriff** steht im Prepped-Protokoll (Pfad, Akteur, Ergebnis).
- **Antwort bei Erfolg:** `200` mit `{ "stand": "<ISO-Zeit>", "daten": { … } }`.
  **Fehler:** passender Status und `{ "fehler": { "code": "…", "text": "kurzer deutscher Satz" } }`. `text` zeigt das HQ der Person.
- **Zeitlimit im HQ:** 8 Sekunden (Heute: 2 Sekunden). Antwortet Prepped nicht, zeigt das HQ den letzten Stand mit Zeit oder „Prepped nicht erreichbar“.
- Datum/Zeit als ISO 8601 (`2026-12-20T10:00:00Z`), Tage als `2026-12-20`, Anteile als Zahl von 0 bis 1 (nicht Prozent), Geld in Euro als Zahl.

## Lesen (GET)

| Pfad | Query | `daten` |
|---|---|---|
| `/kennzahlen` | `tage` = 7, 30, 90 oder 365 | `kennzahlenSchema`: `konten` (gesamt, neu, Verlauf je Tag), `aktiv` (dau, wau, mau, Verlauf), `northStar` (wert, vorwoche, Verlauf je Woche), `retentionW4`, `lernseiten`, `uebungen`, `uploadZuUebung`, `kiKosten` (summe, jeAktiv), `fehlerrate`, `offeneSchulAnfragen` |
| `/ki-kosten` | – | `kiKostenSchema`: `woche` (rollierende 7 Tage: summe, vorwoche), `heute` (Kosten je Funktion, Schlüssel wie in `funktionen`), `funktionen` (Aufrufe, Ø, Summe, Trend, p50/p95, Fehlerrate), `tage`, `monate`, `fehlgeschlagen` |
| `/server` | – | `serverSchema`: `installationen` (Status, Version, Uptime 30 Tage, Antwortzeit, letztes Update), `auslastung` (cpu/ram/platte mit Verlauf 24 h), `container`, `updates` (Auto-Update-Läufe), `backups`, `dienste` |
| `/konten` | `suche`, `rolle`, `alter`, `status`, `schulform`, `sortierung`, `seite` (leere werden weggelassen) | `kontenSchema`: `gesamt`, `seite`, `proSeite` (höchstens 100), `konten[]` (id, nummer, benutzername, rolle, altersgruppe, status, schule, plan, seit, zuletztAktiv) |
| `/konten/{id}` | – | `kontoDetailSchema`: wie eine Zeile, dazu `nutzung` (nur Zahlen) und `notfallEinsichtAktiv` |
| `/datenschutz-anfragen` | – | `datenschutzSchema`: `anfragen[]` (id, art, eingang, status, erledigtAm, kontoId, kontoNummer, identitaetGeprueft, unter14) |

Wichtige Regeln für Prepped:

- `/konten` und `/konten/{id}` liefern **keine Mail-Adresse und keine Namen**, nur Benutzername und öffentliche Nummer (`#2481`).
  Die Suche (`suche`) trifft Benutzername, `#Nummer` und Schulname.
- **Unter 14 (`altersgruppe = "u14"`): `nutzung` immer `null`.** Das HQ erzwingt es zusätzlich selbst.
- `altersgruppe`: `u14`, `ab14`, `ab18`. `rolle`: `schueler`, `lehrkraft`, `schul_admin`. `status`: `aktiv`, `gesperrt`, `loeschung_angefragt`, `geloescht`.
- `/ki-kosten`: `heute` und der Schlüssel in `funktionen[].schluessel` müssen übereinstimmen (die Tageslimits hängen daran).
- `/datenschutz-anfragen`: nur Art, Eingang, Status und Verweise. Das HQ rechnet die **Frist = Eingang + 30 Tage** selbst (Wiener Kalendertag).
- Alle Summen dürfen nur Summen sein, nie Personen. Zahlen in PostHog (Trichter) sind getrennt und stehen nicht hier (siehe unten).

## Aktionen (POST `/aktionen/{name}`)

Body `aktionEingabeSchema` (JSON): `kontoId` (Pflicht), `grund` (mindestens 10, höchstens 500 Zeichen), `tutorLimitTag` (0 bis 500), `dauerMin` (5 bis 120).
Antwort `daten`: `{ "ok": true }`, bei `notfall-einsicht-start` zusätzlich `einsichtId`, `bis` (ISO) und `adminPfad` (Pfad im Prepped-Admin, beginnt mit `/`).
Jede Aktion wird in Prepped **einzeln freigeschaltet** und protokolliert (mit Akteur und `grund`). Nicht erlaubt: `403`/`409` mit `fehler.text`.

| Name | Wirkung | Wer im HQ | Body |
|---|---|---|---|
| `passwort-link` | Link zum Zurücksetzen an die Konto-Mail (unter 14: Eltern-Mail) | Owner, Admin, Support (Recht „Nutzer“ voll) | `kontoId` |
| `sperren` | Konto sperren | nur Owner | `kontoId`, `grund` |
| `entsperren` | Sperre aufheben | nur Owner | `kontoId`, `grund` |
| `tutor-limit` | Tutor-Anfragen pro Tag ändern | nur Owner | `kontoId`, `tutorLimitTag` |
| `notfall-einsicht-start` | befristete Einsicht **im Prepped-Admin** öffnen | nur Owner, Pflicht-Grund | `kontoId`, `grund`, `dauerMin` (HQ-Standard 30) |
| `notfall-einsicht-ende` | Einsicht sofort beenden | nur Owner | `kontoId` |

Das HQ prüft Rolle, Eingabe und Bestätigung **vor** dem Aufruf, schlägt das Konto vorher nach (so steht im HQ-Protokoll die echte Nummer)
und schreibt das Ergebnis (auch Misserfolg) ins HQ-Protokoll.

**Notfall-Einsicht:** Das HQ zeigt auch dann **keine Inhalte**. Prepped öffnet die Einsicht in seinem eigenen Admin und liefert nur den Verweis
(`adminPfad`) und `bis`. Das HQ begrenzt die Dauer selbst auf die gewählte Zeit (auch wenn `bis` später wäre), zeigt den Verweis nur bis
dahin und ruft beim Beenden `notfall-einsicht-ende` auf. Gelingt das nicht, bleibt die Einsicht im HQ als „aktiv“ stehen (Prepped weiß es noch nicht beendet).
Prepped muss `grund`, Akteur und Dauer in **seinem** Protokoll festhalten und die Einsicht serverseitig zum Zeitpunkt `bis` selbst schließen.

Noch **nicht** im Vertrag (spätere Etappen, bis dahin Verweis „Im Prepped-Admin öffnen“): Export und Löschung von Konten, Meldungen entscheiden,
Umfragen, Benachrichtigung „Wunsch live“, Störungsbanner setzen, Schul-Zugang verlängern, Feedback/Wünsche für das Postfach.

## Erweiterung Version 2 (Etappe 8: Meldungen, Schulen, Wünsche, Umfragen)

Version 1 bleibt unverändert; das HQ sendet jetzt `x-hq-vertrag: 2`. Prepped muss **1 und 2** annehmen. Formen: Abschnitt „Version 2“ in `lib/prepped-vertrag.ts`.

| Pfad | `daten` |
|---|---|
| `GET /meldungen` | `meldungenSchema`: nur Nummer, Art, Grund, Rolle der meldenden Person, Schule (Name, Form), Zeitpunkt, Status, `vorpruefungGesperrt`, `adminPfad`. **Nie der gemeldete Inhalt.** |
| `GET /schul-anfragen` | `schulAnfragenSchema`: Schule, Ort, Form, Ansprechperson, Funktion, Mail, Nachricht, Eingang (Daten von Lehrkräften, keine Schüler:innen) |
| `GET /schul-zugaenge` | `schulZugaengeSchema`: Schule, Lizenzen, Plätze (nur Summen), `lizenzBis` |
| `GET /wuensche` | `wuenscheSchema`: Text, Rolle, Stimmen, Eingang, Status; **anonym**, keine Konto-Verweise |
| `GET /umfragen` | `umfragenSchema`: Umfrage mit Regeln, Fragen, Rücklauf; Freitext-Antworten nur anonym und ohne Verweis auf Konten |

Neue Aktionen (`POST /aktionen/{name}`, Antwort `aktionAntwortV2Schema`): `meldung-entscheiden`, `schul-zugang-verlaengern`, `wunsch-live`, `umfrage-anlegen`, `umfrage-status`.

Zusatzregeln für den Prepped-PR (nicht verhandelbar):

- **Umfragen:** Prepped prüft **selbst** Alter mindestens 14 und Zustimmung (Analyse/Befragung) und lehnt `umfrage-anlegen` mit anderen Regeln als `UMFRAGE_REGELN` ab (anonym, 12 Monate Aufbewahrung, eine Umfrage je Person in 14 Tagen). Das HQ prüft dasselbe vor dem Senden, aber Prepped darf sich nicht darauf verlassen.
- `schul-zugang-verlaengern`: Obergrenze `lizenzBis` = 2028-08-31; Protokoll in Prepped mit Akteur und Grund.
- `meldung-entscheiden`: Entscheidung steht im Prepped-Protokoll mit Akteur und Grund; die Aktion gibt keinen Inhalt zurück.
- `wunsch-live`: Benachrichtigung nur an die Stimmgebenden, zurück kommt nur die Anzahl.
- Keine Inhalte (Lernseiten, Tutor-Chats, Uploads, gemeldete Texte oder Bilder) in einer dieser Antworten.

Der Satz „Noch nicht im Vertrag“ gilt nur noch für Social, Wissen und Releases (Etappe 9 und 10).

## Was Prepped NICHT hier liefert (andere Quellen im HQ)

- **Sentry** (Top-5-Fehler) und **PostHog** (Trichter, Kohorten, nur Summen, nie unter 14): direkte, schreibgeschützte Clients im HQ
  (`lib/integrationen/sentry.ts`, `posthog.ts`). Nur mit eigenen Schlüsseln in der `.env`.
  **Offener Punkt für den Prepped-PR:** Die Ereignisnamen im Trichter (`registriert`, `onboarding_abgeschlossen`, `stoff_hochgeladen`, `uebung_beantwortet`)
  und die Eigenschaft `altersgruppe` an den Ereignissen sind eine **Annahme** (`FUNNEL_SCHRITTE` in `lib/integrationen/posthog.ts`). Prepped muss sie so senden
  (und nur mit Zustimmung, nie unter 14) oder die Namen werden im HQ angepasst.
- **HQ selbst:** Datenbank-Antwortzeit, gescheiterte Jobs, `backups/.update-status` und die Sicherungsdateien des HQ.

## Prüfliste für den Prepped-PR

1. Schlüssel-Verwaltung (Admin → Sicherheit): ausstellen, sperren, jeder Zugriff im Protokoll; Abweisung ohne gültigen Schlüssel ebenfalls im Protokoll.
2. Die sechs Lese-Routen mit exakt den Formen aus `lib/prepped-vertrag.ts`; Tests dort gegen dieselben Beispielantworten wie `test/prepped-mock.ts`.
3. `u14` ⇒ `nutzung: null`; keine Mail-Adressen, keine Namen, keine Inhalte in irgendeiner Antwort (Test dafür).
4. Die Aktionen einzeln freischaltbar, mit `grund` im Protokoll; `notfall-einsicht-*` mit Befristung auf Prepped-Seite.
5. Die Zahlen im HQ stimmen mit Prepped-Admin → Übersicht überein (Fertig-wenn-Punkt der Etappe 6, erst dann abhaken).
6. Version 2: die fünf Lese-Routen und fünf Aktionen oben; `x-hq-vertrag` 1 und 2 annehmen; Tests mit denselben Beispielantworten wie `test/prepped-mock.ts`.
7. Neue `.env`-Werte im HQ nach dem Merge: `PREPPED_HQ_SCHLUESSEL` (und prüfen, dass `PREPPED_INTERN_URL` aus dem Container erreichbar ist, siehe docs/BETRIEB.md).
