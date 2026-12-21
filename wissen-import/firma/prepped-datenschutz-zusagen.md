---
titel: Prepped: Datenschutz-Zusagen und Datenflüsse
bereich: firma
---
# Prepped: Datenschutz-Zusagen und Datenflüsse

Zusammenfassung von `docs/sicherheit.md` im Prepped-Repo und der Schreibregeln zu Datenaussagen. **Verbindlich ist immer die Datenschutzerklärung in der App** (`/datenschutz`). Rechtstexte (Datenschutz, Nutzungsbedingungen, Impressum, Einwilligungen) ändert niemand ohne Rechtsprüfung.

## Was Prepped speichert

- Konto: Benutzername, Name, E-Mail, Passwort-Hash, Zeitpunkte, Schule und Klassen, Geräte-Sitzungen, Passkeys, Plan und Codes; bei unter 14 die Mail der Eltern (kein Geburtsdatum).
- Lernen: geöffnete Themen, Anzahl der Tutor-Fragen pro Tag, selbst Angelegtes (Übungssets, Fehlerheft, Schreibaufgaben, Vokabel-Stand, Probeschularbeiten).
- Merkzettel und Lernkarten-Fortschritt liegen nur im Browser, nicht am Server.
- Der Export „Meine Daten herunterladen“ und „Konto löschen“ stehen unter „Mein Konto“; die Löschfrist für Chats ist einstellbar.

## Wer sieht was

- **Tutor-Chats:** nur die Person selbst, auch der Admin nicht. Löschbar jederzeit, automatisch nach 6 Monaten ohne neue Nachricht, mit dem Konto sowieso. Fotos gehen nur an Anthropic und werden nicht gespeichert.
- **Fragen für die Lehrkraft:** Die Klasse sieht keine Namen, der Admin schon.
- **Hochgeladener Stoff und Mitschriften:** Lehrkräfte des Kurses und der Admin sehen sie. Darum steht dort „Nicht geteilt“ und nicht „Nur für dich“.
- **Wünsche:** Der Admin sieht, von wem sie sind, die anderen nur den Text.
- E-Mail-Adressen anderer Personen sieht nur der Admin.

## Welche Dienste Daten bekommen

| Dienst | Wofür | Hinweis |
|---|---|---|
| Anthropic (USA) | alles mit KI, Websuche im Tutor | erst nach Einwilligung; KI-Anfragen ohne Namen; laut Anbieter kein Training mit API-Daten |
| ElevenLabs (USA, optional) | Podcast-Skripte, Hörfassungen, Transkription | nur wenn eingerichtet |
| Sentry (EU) | Fehlerberichte | über eigenen Tunnel ohne IP; Replay nur mit Einwilligung |
| PostHog (EU) | Nutzungsmessung | nur mit Einwilligung „Statistik“, nie unter 14, nie bei Schulkonten |
| Google, Apple | Login | nur wenn eingerichtet |

Keine externen Schriften, Skripte oder CDNs. KI nur nach Einwilligung; unter 14 braucht es die Zustimmung der Eltern. Soziale Funktionen sind zunächst aus.

## Aussagen, die nie gemacht werden dürfen

Aus den Schreibregeln (Abschnitt 6.1):

- „Daten bleiben in der EU“ oder „bei uns“: falsch, KI-Anfragen gehen an Anthropic (USA) und Sprache an ElevenLabs (USA).
- Richtig ist die feste Formel: „Server und Datenbank liegen in der EU. KI-Anfragen gehen ohne Namen an Anthropic (USA).“ Dazu: „Kein Verkauf von Daten.“
- „Nur für dich“ für Stoff, den Lehrkräfte oder der Admin sehen.
- „Keine Werbung“ außerhalb der Rechtstexte.
- Hinweise, die verraten, ob ein Konto existiert (Login, Passwort vergessen).

## Schul-Installationen

Bei einer eigenen Installation für eine Schule ist **die Schule verantwortlich**, der Betreiber Auftragsverarbeiter und PostHog Unter-Auftragsverarbeiter. Vor jeder Messung: Zustimmung der Schulleitung (am besten schriftlich) und Prüfung der Datenschutzerklärung der Installation unter Admin → Rechtliches.

## Offene Lücken laut Product Audit

Die Rechtslage unter 14 und die Rechtsform für den Marktplatz Lernapps waren im Audit vom 16.12.2026 nicht Teil der Prüfung und bleiben offene Lücken.
