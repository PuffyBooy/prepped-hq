---
titel: Messung mit PostHog und UTM-Links für Kampagnen
bereich: marketing
---
# Messung mit PostHog und UTM-Links für Kampagnen

Zusammenfassung von `docs/posthog.md` im Prepped-Repo. PostHog läuft in der EU-Cloud (Frankfurt) und misst Seitenaufrufe, Klicks, den Weg von der Startseite bis zur Registrierung und maskierte Sitzungsaufzeichnungen. Ereignisse und KPIs siehe „Bericht: KPIs, Tracking-Ereignisse und A/B-Tests“.

## Wann gemessen wird

- **Nur mit Einwilligung „Statistik“** im Cookie-Banner.
- Nie für Schüler:innen, die nicht „mindestens 14“ angegeben haben; nie für Konten mit Schulbezug; nie in Demo-Konten, nie bei „Als Nutzer ansehen“, nie auf Test-Adressen.
- Klicks werden ohne sichtbaren Text der Elemente gesendet, Eingaben nie, die IP-Adresse geht nie an PostHog (Proxy). Das Herkunftsland bestimmt der Server selbst aus einer lokalen Datei; es gehen weder Stadt noch Region noch IP raus.
- Server-Ereignisse (zum Beispiel KI-Kosten je Zweck) folgen denselben Regeln. Hintergrund-Jobs senden nichts.
- Auf Schul-Installationen nur mit zusätzlicher Freigabe und Zustimmung der Schule als Verantwortlicher (siehe „Prepped: Datenschutz-Zusagen und Datenflüsse“).

## Einrichtung (einmalig)

1. Konto in der **EU-Region** anlegen (nicht US), Projekt für prepped.at; der Gratis-Plan reicht.
2. In den Projekteinstellungen: IP-Daten verwerfen, Aufbewahrung auf 12 Monate (so steht es in der Datenschutzerklärung), Session Replay mit maskierten Eingaben.
3. Auftragsverarbeitungsvertrag (DPA) in PostHog abschließen.
4. Optional ein Schlüssel mit Löschrecht für Personen, damit beim Konto-Löschen auch die PostHog-Daten verschwinden. Fehlt er, steht bei jedem gelöschten Konto eine Warnung im Server-Log, und die Person muss dann von Hand in PostHog gelöscht werden.
5. Schlüssel nur in die `.env` der Produktions-Installation (nicht Schule, nicht Test), danach App neu starten.

## Trichter „Besucher zu Nutzer“

Schritte: Startseite, Seite „Registrieren“, `registrierung_schritt_2`, `registrierung_abgeschickt`, Seite „Registrierung bestätigen“. Gezählt wird nur, wer „Statistik“ erlaubt hat, die Zahlen sind also eine Stichprobe.

## Links kennzeichnen (UTM)

Links, die Prepped nach außen gibt, bekommen drei Merkmale, damit die Herkunft sichtbar wird:

| Merkmal | Bedeutung | Werte |
|---|---|---|
| `utm_source` | woher | `email`, `instagram`, `tiktok`, `linkedin`, `youtube`, `whatsapp`, `facebook`, `pinterest` |
| `utm_medium` | welche Art | `social`, `ratgeber`, `outreach`; bei Mails `willkommen`, `erinnerung`, `benachrichtigung`, `signatur` |
| `utm_campaign` | frei, kurz | zum Beispiel `matura26`, `pruefung_bald`, `schulstart` |

Regeln:

- Nur Kleinbuchstaben, Ziffern, Unterstrich und Bindestrich. Keine Namen, E-Mails oder Kennungen von Personen.
- Nie an Links mit Token (Passwort setzen, E-Mail bestätigen, Einladung, Eltern-Zustimmung) und nie an Links **innerhalb** von prepped.at; sonst wird die echte Herkunft überschrieben.
- Beispiele: Instagram-Bio oder Post auf die Startseite mit `source=instagram`, `medium=social` und einer Kampagne; Ratgeber-Artikel geteilt mit `medium=ratgeber`; Mail an Schulen mit `source=email`, `medium=outreach`, `campaign=direktionen_2027`; E-Mail-Signatur mit `source=email`, `medium=signatur`.
- Automatische Mails (Willkommen, Erinnerungen, Antworten auf Feedback) sind schon gekennzeichnet; Einladungs-, Passwort- und Bestätigungslinks bewusst nicht.
- Auswertung: PostHog → Web analytics → Channels/UTM oder im Trichter nach `utm_source` aufteilen.

Die Social-Posts im HQ verwenden dieselben Merkmale für die Kennzahlen je Post.
