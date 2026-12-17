# Mail – Prepped HQ

Stand 17.12.2026. Entscheidungen von Alex vom 16.12.2026. Ersetzt die ältere Aussage im Entwurf
(`Plan.dc.html`, „Eigener E-Mail-Server: nicht bauen“): **Es gibt einen eigenen Mail-Server (Stalwart).**

## Ziel

- Postfächer `@prepped.at` laufen selbst gehostet auf Alex' Server und sind **im HQ steuerbar** (anlegen, Zugriff,
  Signatur, Weiterleitung).
- **Wichtigste Anforderung:** Jedes Postfach ist per **IMAP** verbindbar (Alex nutzt Spark, andere Apple Mail).
- Das HQ-Postfach zeigt die Mails aller freigegebenen Adressen plus Feedback, Meldungen und Wünsche aus Prepped in
  **einem** Eingang.

## Bausteine

| Teil | Wahl | Warum |
|---|---|---|
| Mail-Server | **Stalwart** (1.x, AGPL, ein Container) | IMAP, JMAP, SMTP, Spamfilter, DKIM, Web-Admin und Verwaltungs-API in einem |
| Ausgehend | **Brevo SMTP-Relay** (`smtp-relay.brevo.com:587`), austauschbar | Oracle Cloud sperrt Port 25 ausgehend. Brevo gratis 300 Mails/Tag. Konto `hallo@prepped.at`, Domain prepped.at bei Brevo verifiziert. |
| Eingehend | Port 25 direkt an Stalwart | MX zeigt auf `mail.prepped.at` |
| HQ ↔ Stalwart | **JMAP** (Mails lesen, senden, Ordner) + **Verwaltungs-API** (Adressen, Aliasse, Passwörter) | JMAP ist schneller und einfacher als IMAP für eine Web-App |
| Geräte ↔ Stalwart | **IMAP** 993 + SMTP-Submission 465/587 | Spark, Apple Mail, Handy |

Alternativen nur, wenn Brevo nicht passt: Mailgun (nicht mehr im Student Pack), Amazon SES, Postmark.

## Server-Checkliste (Alex mit Claude Code, Etappe 7)

1. Ordner `mail/` in diesem Repo mit eigener `docker-compose.yml` für Stalwart, Volume `stalwart-daten`,
   Web-Admin nur auf `127.0.0.1:8080` (über SSH-Tunnel oder HQ erreichbar, nie offen).
2. **Oracle Cloud:** in der Security List und mit `iptables` eingehend öffnen: 25 (SMTP), 465 und 587 (Submission),
   993 (IMAPS). 143/110 nicht öffnen. Vorher prüfen, ob eingehend 25 bei der Tenancy funktioniert
   (`telnet mail.prepped.at 25` von außen).
3. TLS: Zertifikat für `mail.prepped.at` (Stalwart holt es selbst per ACME, oder Caddy reicht es durch). Im gemeinsamen
   Eingang darf `mail.prepped.at` nicht von einer App beansprucht werden.
4. Stalwart: Relay für ausgehende Mails auf Brevo stellen (Host, Port 587, STARTTLS, Brevo-SMTP-Zugang aus `.env`).
5. DNS bei World4You (Alex):
   - `A mail.prepped.at` → Server-IP, dazu **PTR/Reverse-DNS** bei Oracle auf `mail.prepped.at`.
   - `MX prepped.at` → `mail.prepped.at` (**erst beim Umzug**, siehe unten).
   - **SPF:** `v=spf1 include:spf.brevo.com mx -all` (mit bestehenden Einträgen zusammenführen, nur EIN SPF-Eintrag).
   - **DKIM:** Brevo-Schlüssel (schon gesetzt) + eigener Stalwart-Schlüssel (anderer Selector).
   - **DMARC:** `_dmarc.prepped.at` erst `p=none` mit Berichtsadresse, nach 2 Wochen ohne Probleme `p=quarantine`.
   - Für Apple-Mail/Spark-Komfort: `autoconfig`/`autodiscover` und SRV-Einträge `_imaps._tcp`, `_submission._tcp`.
6. Test: mail-tester.com mindestens 9/10, Gmail und Outlook kommen im Posteingang an.

## Umzug von World4You

World4You hat noch ca. 3 freie Postfächer. **Nicht dringend, nur planen.** Bis zum Umzug kann das HQ als Plan B die
World4You-Postfächer per IMAP lesen und per Brevo senden.

Reihenfolge beim Umzug:
1. Alle Adressen in Stalwart anlegen (über das HQ).
2. Mails kopieren mit `imapsync` (World4You → Stalwart), je Postfach.
3. MX auf `mail.prepped.at` umstellen (TTL vorher auf 300 senken).
4. Nach 48 Std. noch einmal `imapsync` für Nachzügler, dann World4You-Postfächer kündigen.
5. Spark/Apple Mail auf den neuen Server umstellen (Einrichtungs-Mail aus dem HQ).

## Im HQ

### Eingang (Postfach-Seite)

- Worker holt neue Mails per JMAP (Push über JMAP EventSource, Rückfall alle 60 s) für jede Adresse in
  `postfach_adresse`, ordnet sie per `Message-ID`/`In-Reply-To` einem `postfach_gespraech` zu.
- Feedback, „Fehler melden“ und Wünsche aus Prepped kommen über die Lese-Schnittstelle als Gespräche mit
  `quelle = prepped`.
- Antworten aus dem HQ gehen per JMAP-Submission über Stalwart (→ Brevo) mit der Absender-Adresse des Gesprächs und
  der passenden Signatur. Die gesendete Mail liegt danach auch im IMAP-Ordner „Gesendet“, Spark sieht sie also.
- Status, Zuständig, Notizen und Kategorien leben nur in der HQ-Datenbank, nicht im Mail-Server.

### Adressen & Signaturen (Assistent „Neue Adresse“)

Alex' Wunsch: **neue Adresse → automatisch Signatur und alles.** Ein Assistent, ein Klick am Ende:
1. Art: persönlich (z. B. `mia@`), Team-Postfach (z. B. `support@`) oder Alias/Weiterleitung.
2. Person(en) aus Team & Zugänge, Weiterleitung optional.
3. Signatur: aus dem HQ-Profil nach Vorlage (persönlich A1/C2, Team H1/H2 aus dem Prepped-Signatur-Paket), Vorschau.
4. Anlegen: Postfach/Alias in Stalwart (Verwaltungs-API), Absender bei Brevo (API), Signatur speichern, Eintrag in
   Team & Zugänge, Einrichtungs-Mail an die Person mit Zugangsdaten-Link (Passwort setzt die Person selbst), Download
   eines **Apple-Mail-Profils** (`.mobileconfig`) und eine kurze **Spark-Anleitung**.
5. Protokoll-Eintrag.

Ehrlich dazuschreiben: Spark und Apple Mail speichern die Signatur selbst. Beim Senden aus dem HQ kommt sie
automatisch, in Spark muss man sie einmal kopieren (Knopf „Signatur kopieren“).

## Sicherheit

- Stalwart-Admin-Token, Brevo-Zugang und API-Schlüssel nur in `.env`.
- Passwörter der Postfächer setzt jede Person selbst über den Einrichtungs-Link; das HQ speichert keine.
- Zugriff auf eine Adresse im HQ nur laut `postfach_zugriff`; `alex@` sieht nur Alex.
- Mails von Eltern und Schüler:innen enthalten Personendaten: in Listen Adressen kürzen, nichts davon in den
  Wochenbericht oder über MCP ohne Rolle „Support“.
- Speicherdauer: erledigte Gespräche 24 Monate, dann löschen (in `docs/DATENSCHUTZ.md` festhalten).

## Fertig, wenn

Siehe Etappe 7 in `docs/PLAN.md`: Mail an support@ erscheint im HQ und in Spark, Antwort kommt bei Gmail im
Posteingang an (SPF, DKIM, DMARC bestanden), neue Adresse ist in unter 2 Minuten per IMAP verbindbar.
