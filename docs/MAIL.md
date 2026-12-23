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
| Eingehend | Port 25 direkt an Stalwart | MX zeigt auf `mx.prepped.at` |
| HQ ↔ Stalwart | **JMAP** (Mails lesen, senden, Ordner) + **Verwaltungs-API** (Adressen, Aliasse, Passwörter) | JMAP ist schneller und einfacher als IMAP für eine Web-App |
| Geräte ↔ Stalwart | **IMAP** 993 + SMTP-Submission 465 | Spark, Apple Mail, Handy |

Alternativen nur, wenn Brevo nicht passt: Mailgun (nicht mehr im Student Pack), Amazon SES, Postmark.

## Server-Checkliste (Alex mit Claude Code, Etappe 7)

1. Ordner `mail/` in diesem Repo mit eigener `docker-compose.yml` für Stalwart, Volume `stalwart-daten`,
   Web-Admin nur auf `127.0.0.1:8080` (über SSH-Tunnel oder HQ erreichbar, nie offen).
2. **Oracle Cloud:** in der Security List und mit `iptables` eingehend öffnen: 25 (SMTP), 465 (Submission, 587 hat Stalwart nicht),
   993 (IMAPS). 143/110 nicht öffnen. Vorher prüfen, ob eingehend 25 bei der Tenancy funktioniert
   (`telnet mx.prepped.at 25` von außen).
3. TLS: Zertifikat für `mx.prepped.at` (Stalwart holt es selbst per ACME, oder Caddy reicht es durch). Im gemeinsamen
   Eingang darf `mx.prepped.at` nicht von einer App beansprucht werden.
4. Stalwart: Relay für ausgehende Mails auf Brevo stellen (Host, Port 587, STARTTLS, Brevo-SMTP-Zugang aus `.env`).
5. DNS bei World4You (Alex):
   - `A mx.prepped.at` → Server-IP, dazu **PTR/Reverse-DNS** bei Oracle auf `mx.prepped.at`.
   - `MX prepped.at` → `mx.prepped.at` (**erst beim Umzug**, siehe unten).
   - **SPF:** bis zum Umzug `v=spf1 include:spf.w4ymail.at include:spf.brevo.com ~all` (World4You sendet noch), nach dem Umzug `v=spf1 include:spf.brevo.com mx -all`. Nur EIN SPF-Eintrag.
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
3. MX auf `mx.prepped.at` umstellen (TTL vorher auf 300 senken).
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

## Schnittstellen zu Stalwart (Quellen und Annahmen)

Gebaut in Etappe 7 in `lib/integrationen/stalwart.ts` und `brevo.ts`. **Nichts davon wurde gegen einen echten Stalwart oder
Brevo geprüft** (kein Zugang in der Bauumgebung). Tests laufen gegen einen nachgebauten Mock (`test/stalwart-mock.ts`), der
nur beweist, dass das HQ die hier beschriebenen Formate schickt, nicht dass Stalwart sie so versteht.

**Verwaltung** (Stalwart 1.x, alles JMAP auf `POST /jmap/`, Capability `urn:stalwart:jmap`, `Authorization: Bearer <API-Schlüssel>`):

| Zweck | Methode | Quelle |
|---|---|---|
| Domain anlegen/lesen, DNS-Zone | `x:Domain/set`, `x:Domain/get` (Felder u. a. `name`, `dkimManagement`, `dnsZoneFile`) | https://stalw.art/docs/ref/object/domain |
| Postfach, Alias, Passwort | `x:Account/set` (Typ `User`; `credentials` mit `{"@type":"Password","secret":…}`, `aliases` mit `{name, domainId, enable}`) | https://stalw.art/docs/ref/object/account, https://stalw.art/docs/email/addresses/ |
| Relay zu Brevo | `x:MtaRoute/set` (`@type: "Relay"`, `host`, `port`, `auth: Basic`) | https://stalw.art/docs/ref/object/mta-route |
| Ausgehende Mails über das Relay | `x:MtaOutboundStrategy/set` (Singleton, Feld `route`) | https://stalw.art/docs/ref/object/mta-outbound-strategy |
| Verwaltungs-Zugang, API-Schlüssel | Bearer-Schlüssel | https://stalw.art/docs/auth/authentication/api-key/, https://stalw.art/docs/management/ |
| Docker, Volumes, Ports, Erststart | Image `stalwartlabs/stalwart:v1`, `/etc/stalwart`, `/var/lib/stalwart`, `STALWART_RECOVERY_ADMIN` | https://stalw.art/docs/install/platform/docker |

**Mails lesen und senden:** Standard-JMAP (RFC 8620 und 8621) auf demselben `/jmap/`: `Mailbox/get`, `Email/query`, `Email/changes`,
`Email/get`, `Email/set`, `Identity/get`, `EmailSubmission/set`. Gesendete Mails liegen danach im Ordner „Gesendet“.

**Brevo:** `POST https://api.brevo.com/v3/senders` mit Header `api-key` und Body `{name, email}` legt einen Absender an
(Quelle: https://developers.brevo.com/reference/create-sender), `GET /v3/senders` listet sie. Das HQ legt Absender nur an, wenn sie fehlen.

**Annahmen (noch zu prüfen, deshalb Etappe 7 offen):**

1. Der Admin-Schlüssel darf mit `accountId` die Postfächer anderer Konten per JMAP lesen und in deren Namen senden. Der Worker prüft
   das über `/.well-known/jmap` und schreibt einen klaren Fehler an die Adresse, falls nicht. Alternative wäre ein API-Schlüssel je Konto
   (mit `impersonate`).
2. `x:Domain/get` mit `ids: null` liefert alle Domains. Listen (`credentials`, `aliases`) sind bei Stalwart Objekte mit Positionen als Schlüssel (`{"0": {…}}`), nie JSON-Arrays; einzelne Einträge ändert der Pfad `credentials/0` (stalw.art/docs/configuration/object-encoding). Das echte Format zeigte der Fehler `invalidPatch` am 23.12.2026.
3. Das Feld `route` der Strategie nimmt die Id der Route.
4. `Email/set` beim Senden akzeptiert eine selbst gesetzte `messageId`.
5. Brevo nimmt einen Absender auf einer schon authentifizierten Domain ohne Bestätigungsmail an.
6. Das Apple-Mail-Profil (`.mobileconfig`) wurde auf keinem Gerät ausprobiert.

**Bewusst anders als im Plan oder im Entwurf (Etappe 7):**

- Kein Passwort im HQ: Die Einrichtungs-Mail enthält einen Einmal-Link (7 Tage), auf dem die Person ihr Postfach-Passwort selbst
  setzt. Das Passwort geht nur an Stalwart, wird nicht gespeichert und nicht protokolliert.
- Neue Mails werden nur alle 60 Sekunden abgeholt. JMAP-Push (EventSource) ist nicht gebaut.
- „Kopie weiterleiten“ (Entwurf) fehlt (bräuchte Sieve), ebenso „Adresse deaktivieren“. Ein Alias hängt als zusätzliche Adresse am Zielpostfach.
- Feedback, „Fehler melden“ und Wünsche aus Prepped: Aufnahme ist vorbereitet (`quelle = prepped_…`), die Lese-Schnittstelle kommt aber erst
  mit Etappe 6. Das Person-Panel zeigt bis dahin nur den Hinweis.
- `alex@` sieht nur Alex (Owner mit Zugriffseintrag), auch Admins nicht.
- Erledigte Gespräche werden nach 24 Monaten gelöscht (Aufräum-Job). Volume heißt im Compose `stalwart-daten` plus `stalwart-etc`.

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
