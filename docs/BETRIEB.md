# Betrieb – Prepped HQ

Stand 17.12.2026. Server-Einrichtung Schritt für Schritt. Technik: `docs/ARCHITEKTUR.md`, Abschnitt „Betrieb“.
Das HQ läuft auf **demselben Server wie prepped.at** (Oracle Cloud Frankfurt, ARM, Ubuntu, Docker + Caddy), aber mit
**eigenen Containern, eigener Datenbank, eigenen Geheimnissen, eigenen Backups und eigenem Auto-Update**.

Wer macht was: Die Schritte mit **(Alex)** musst du selbst machen (DNS, Anmeldungen, Passwörter). Den Rest kann
Claude Code am Server für dich ausführen.

## Überblick

| Was | Wert |
|---|---|
| Ordner am Server | `~/prepped-hq` |
| Installationsname | `prepped-hq` (`COMPOSE_PROJECT_NAME`) |
| Container | `hq-app` (Webseite), `hq-worker` (Hintergrund), `hq-db` (PostgreSQL 17) |
| Port | nur `127.0.0.1:3040`, von außen nicht erreichbar |
| Adresse | `https://team.prepped.at` über den gemeinsamen Eingang (Caddy) |
| Image | `ghcr.io/puffybooy/prepped-hq`, gebaut von GitHub Actions für ARM |

> **Abkürzung:** `bash scripts/installieren.sh` erledigt die Schritte 1 und 3 bis 7 in einem Rutsch (nur DNS und Prepped-PR aus Schritt 2 musst du vorher selbst haben).

## 1. Voraussetzungen prüfen

Am Server (SSH):

```bash
docker --version && docker compose version     # Docker mit Compose-Plugin
docker ps --format '{{.Names}}'                # der gemeinsame Eingang und Prepped laufen
free -m                                        # genug freier Arbeitsspeicher (HQ braucht ca. 1,5 GB Reserve)
```

Reicht der Arbeitsspeicher nicht, braucht das HQ einen zweiten kleinen Server (offene Frage 2 in `docs/PLAN.md`).

## 2. DNS und Eingang (Alex)

1. **(Alex)** Bei World4You (DNS) einen `A`-Eintrag `team` → IP des Servers anlegen (dieselbe IP wie `prepped.at`).
2. Der gemeinsame Eingang muss `team.prepped.at` kennen. Das ist ein **eigener PR im Prepped-Repo**
   (`PuffyBooy/Prepped`): `team` zu den festen Subdomains in `app/api/intern/tls-erlaubt/route.ts` und ein Block
   `team.prepped.at → 127.0.0.1:3040` in `eingang/Caddyfile`. Erst nach dem Merge dort und dem Auto-Update von
   Prepped bekommt `team.prepped.at` sein Zertifikat. Die Änderungen dort (nach dem Stil der bestehenden Dateien):

   ```ts
   // app/api/intern/tls-erlaubt/route.ts
   const FESTE_SUBDOMAINS = ["www", "test", "test-sc", "sacrecoeur", "team"];
   ```

   ```caddyfile
   # eingang/Caddyfile – Prepped HQ (eigene Installation, Ordner ~/prepped-hq)
   team.{$BASIS_DOMAIN} {
   	import seite {$HQ_PORT}
   }
   ```

   Dazu `HQ_PORT=3040` in `~/eingang/.env` und als Umgebungsvariable des Eingangs in dessen `docker-compose.yml`
   (wie `SC_PORT`). Die Block-Reihenfolge ist egal, `team.…` muss nur vor dem Sammelblock `https://` stehen.

## 3. Ordner und `.env` anlegen

```bash
cd ~
git clone https://github.com/PuffyBooy/prepped-hq.git prepped-hq
cd prepped-hq
cp .env.example .env
chmod 600 .env
```

Dann `.env` bearbeiten. **Geheimnisse gehören nur in diese Datei**, nie ins Repo:

```bash
openssl rand -base64 32     # für POSTGRES_PASSWORD, BETTER_AUTH_SECRET, HQ_VERSCHLUESSELUNG_SCHLUESSEL, BACKUP_PASSPHRASE
```

Bis Etappe 1 sind diese Werte nötig: `COMPOSE_PROJECT_NAME=prepped-hq`, `APP_PORT=3040`,
`HQ_URL=https://team.prepped.at`, `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET` (ohne ihn ist keine Anmeldung möglich) und
`BACKUP_PASSPHRASE`. Die anderen Schlüssel (Google, Buffer, Stalwart …) trägst du erst ein, wenn die jeweilige Etappe
gebaut wird; fehlt einer, zeigt das HQ einen ruhigen Hinweis statt eines Fehlers.

Mails aus dem HQ (Einladungen, „Passwort vergessen“) gehen über das Brevo-Relay und brauchen `BREVO_SMTP_USER` und
`BREVO_SMTP_PASSWORT` (docs/MAIL.md). Ohne sie verschickt das HQ nichts: Beim Einladen zeigt es den Link zum Kopieren,
„Passwort vergessen“ schickt dann keine Mail. Wer sein Passwort vergisst, kommt solange nicht mehr hinein: Das ist ein
bekannter Mangel, bis Brevo verbunden ist (siehe Abschnitt 8).

**(Alex)** Notiere `POSTGRES_PASSWORD`, `HQ_VERSCHLUESSELUNG_SCHLUESSEL` und `BACKUP_PASSPHRASE` im Passwort-Manager.
Ohne `BACKUP_PASSPHRASE` kann kein Backup wiederhergestellt werden, ohne `HQ_VERSCHLUESSELUNG_SCHLUESSEL` sind
gespeicherte Zugangsdaten unlesbar.

## 4. Image holen und erster Start

Das Paket auf ghcr.io ist privat. Einmalig anmelden **(Alex)**: auf GitHub einen Token mit dem Recht
`read:packages` erstellen (Settings → Developer settings → Personal access tokens), dann am Server:

```bash
echo '<TOKEN>' | docker login ghcr.io -u PuffyBooy --password-stdin
```

Das Image gibt es erst, wenn die Tests auf `main` grün waren (GitHub → Actions → CI). Dann:

```bash
bash scripts/deploy.sh          # holt den neuesten Stand von main, sichert, migriert, startet, prüft /api/gesund
docker compose ps               # hq-app, hq-worker, hq-db: alle „healthy“
curl -s http://127.0.0.1:3040/api/gesund
```

Erwartet: `{"status":"ok","datenbank":"ok"}`. Danach `https://team.prepped.at` im Browser öffnen: leere HQ-Seite mit
Menü, hell und dunkel umschaltbar.

Beispieldaten (nur zum Ausprobieren, nicht auf dem Live-Server nötig):
`docker compose run --rm --no-deps hq-app node_modules/.bin/tsx scripts/seed.ts`

## 5. Auto-Update alle 2 Minuten

Ablauf wie bei Prepped: GitHub Actions bauen das Image nur nach grünen Tests. Der Server fragt alle 2 Minuten, ob
auf `main` ein neuer Stand mit fertigem Image da ist (`scripts/auto-update.sh`). Wenn ja: Sicherung, Image tauschen,
Migrationen, `/api/gesund` prüfen, sonst automatisch zurück zur vorigen Version (`scripts/deploy.sh`).

Einrichten mit cron (`crontab -e`):

```cron
*/2 * * * * cd ~/prepped-hq && bash scripts/auto-update.sh >> backups/auto-update-cron.log 2>&1
```

Was zuletzt passiert ist: `cat backups/.update-status`. Von Hand zurück: `bash scripts/deploy.sh --vorher`.

## 6. Backups um 03:30

`scripts/backup.sh` macht `pg_dump` (verschlüsselt mit `BACKUP_PASSPHRASE`) plus das Volume `hq-dateien`, behält
14 Nächte; vor jedem Update läuft es ebenfalls. Einrichten mit cron:

```cron
30 3 * * * cd ~/prepped-hq && bash scripts/backup.sh >> backups/backup.log 2>&1
```

**Offsite-Kopie:** dieselbe Stelle wie bei Prepped. Wie Prepped das macht, steht in dessen Betriebsanleitung. Die
Kopie von `~/prepped-hq/backups/` dorthin wird dort eingetragen, sobald Alex den Ort bestätigt hat (offener Punkt).

### Backup wiederherstellen testen (einmal im Monat und nach jeder größeren Änderung)

Ein Backup, das nie zurückgespielt wurde, ist keins. `scripts/restore-test.sh` prüft das **ohne die echte Datenbank anzufassen**:

```bash
cd ~/prepped-hq
bash scripts/restore-test.sh                                   # neuestes Backup
bash scripts/restore-test.sh backups/db_2026-12-20_033000.dump.enc
```

Was es tut: entschlüsselt die Sicherung mit `BACKUP_PASSPHRASE` (nichts landet unverschlüsselt auf der Platte), legt im Container
`hq-db` eine **eigene Test-Datenbank** `hq_restore_test` an, spielt die Sicherung dort ein und prüft (1) die Zahl der Tabellen,
(2) dass jede Tabelle genau so viele Zeilen hat wie in der Sicherung, (3) dass es Konten und vermerkte Migrationen gibt, und liest die
Dateien-Sicherung (`dateien_*.tar.gz.enc`) auf Lesbarkeit. Zum Schluss löscht es die Test-Datenbank. Es zeigt auch die Zeilenzahlen der echten
Datenbank daneben (Unterschiede sind normal: seit der Sicherung ist etwas passiert). Am Ende steht „FERTIG: … wiederherstellbar“ (Exit-Code 0)
oder ein „FEHLER“ mit Grund.

**Stand der Prüfung:** Das Skript lief mit einer echten **PostgreSQL-16**-Datenbank (nicht 17, kein Docker) gegen die komplette
HQ-Struktur mit Beispieldaten: eine mit `openssl` wie in `backup.sh` verschlüsselte `pg_dump`-Sicherung ließ sich einspielen und
vollständig prüfen (74 Tabellen, alle Zeilen gleich); falsche Passphrase und abgeschnittene Datei brechen mit Fehler ab. **Ungeprüft:** der Lauf
im Container `hq-db` mit PostgreSQL 17 am echten Server (der Weg über `docker compose exec`) und mit einer echten Nacht-Sicherung. **Bitte
einmal am Server ausführen und mir das Ergebnis sagen**, dann kommt der Haken in `docs/PLAN.md`.

**Im Ernstfall (Datenbank kaputt oder verloren)**: nicht das Testskript benutzen, sondern die echte Datenbank ersetzen. Die Schritte sind
bewusst von Hand und **am Server noch nie im Ernstfall gemacht**:

```bash
cd ~/prepped-hq
docker compose stop hq-app hq-worker                       # niemand schreibt mehr
bash scripts/backup.sh                                     # den kaputten Stand sicherheitshalber noch sichern
openssl enc -d -aes-256-cbc -pbkdf2 -in backups/db_<STAND>.dump.enc -pass env:BACKUP_PASSPHRASE \
  | docker compose exec -T hq-db pg_restore -U hq -d hq --clean --if-exists --no-owner
docker compose start hq-app hq-worker
curl -s http://127.0.0.1:3040/api/gesund
```

Dateien (Volume `hq-dateien`) zurückspielen: `openssl enc -d -aes-256-cbc -pbkdf2 -in backups/dateien_<STAND>.tar.gz.enc -pass env:BACKUP_PASSPHRASE |
docker run --rm -i -v prepped-hq_hq-dateien:/daten alpine tar -C /daten -xzf -`. Das Passwort `BACKUP_PASSPHRASE` steht nur im Passwort-Manager und in `.env`:
ohne sie ist kein Backup lesbar.

## 7. Ersten Owner anlegen (einmalig, nach dem ersten Start)

Das HQ hat keine Selbst-Registrierung. Der erste Owner entsteht per Skript, am Server im Ordner `~/prepped-hq`:

```bash
docker compose run --rm hq-app node_modules/.bin/tsx scripts/owner-erstellen.ts
```

Das Skript fragt Name, E-Mail und Passwort (mindestens 12 Zeichen, die Eingabe ist unsichtbar und steht nirgends in einer
Datei oder im Shell-Verlauf). Gibt es schon einen Owner, passiert nichts. Danach unter `https://team.prepped.at/anmelden`
einloggen, **zuerst 2FA einrichten** (Mein Konto) und dann unter Team & Zugänge die anderen einladen.

Die Beispiel-Konten aus `npm run seed` (Mia, Jonas, Lena, Sarah) gibt es nur beim Entwickeln. Auf dem Server überspringt
der Seed sie (`NODE_ENV=production`).

## 8. Owner ohne Zugang (Passwort oder 2FA verloren)

Solange es keinen Passwort-Reset ohne Mail gibt, hilft am Server nur eine Hand am Konto. Das gibt es bewusst nicht als
Skript, weil jedes Skript, das ein Passwort setzt, auch ein Weg für Angreifer wäre. Bis Brevo verbunden ist:
**Ersatzcodes für 2FA und das Passwort in den Passwort-Manager legen.** Für den echten Notfall (Datenbank-Zugriff über
`docker compose exec hq-db psql …`) bleibt offen: Die Schritte sind noch nicht durchgespielt und deshalb nicht aufgeschrieben (Stand Etappe 12).

## 9. Google Kalender anbinden (Alex, einmalig, ab Etappe 5)

Ohne diese Schritte läuft der Kalender trotzdem; die Seite zeigt dann „Google nicht eingerichtet“ und Termine bleiben im HQ.
**Stand: Der Abgleich ist gegen ein nachgebautes Google getestet, noch nicht gegen das echte.** Beim ersten Verbinden bitte
mit einem Test-Termin prüfen (HQ → Google und Google → HQ) und mir Bescheid geben, falls etwas nicht stimmt.

1. **(Alex)** In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt anlegen (z. B. „Prepped HQ“).
2. **APIs & Dienste → Bibliothek → „Google Calendar API“ → Aktivieren.**
3. **APIs & Dienste → OAuth-Zustimmungsbildschirm:** Nutzertyp „Extern“ (oder „Intern“, wenn alle Konten zu einer Google-Workspace-
   Organisation gehören), App-Name „Prepped HQ“, Support-Adresse eintragen. Als Bereich (Scope) hinzufügen:
   `https://www.googleapis.com/auth/calendar`. Solange die App im Modus „Test“ ist, gibt es Zugriff nur für eingetragene
   Testnutzer: die Google-Adressen von Alex und dem Team unter „Testnutzer“ eintragen (bis 100 möglich). Für den
   Dauerbetrieb die App „veröffentlichen“; bei diesem sensiblen Bereich prüft Google sie, ohne Prüfung zeigt Google eine
   Warnseite („nicht verifiziert“), die man mit „Erweitert → Weiter“ bestätigen kann. Für ein kleines Team reicht der Testmodus,
   dort laufen Zugänge aber nach 7 Tagen ab (Google-Regel für Apps im Testmodus): dann in der Kalender-Seite „Neu verbinden“.
4. **APIs & Dienste → Anmeldedaten → Anmeldedaten erstellen → OAuth-Client-ID**, Typ **„Webanwendung“**. Bei
   **„Autorisierte Weiterleitungs-URIs“** genau diese Adresse eintragen (ohne Leerzeichen, ohne Schrägstrich am Ende):

   ```
   https://team.prepped.at/api/google/callback
   ```

   (Zum Entwickeln lokal zusätzlich `http://localhost:3040/api/google/callback`; die Adresse muss zu `HQ_URL` in der `.env` passen.)
5. Client-ID und Client-Secret kopieren und in die `.env` am Server eintragen (nur dort, nie ins Repo):

   ```bash
   GOOGLE_CLIENT_ID=…apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=…
   HQ_VERSCHLUESSELUNG_SCHLUESSEL=…   # openssl rand -base64 32, ohne ihn werden keine Token gespeichert
   ```

   Danach `docker compose up -d` (App und Worker neu starten). **Den Schlüssel `HQ_VERSCHLUESSELUNG_SCHLUESSEL` nie ändern und im
   Passwort-Manager sichern:** Mit einem anderen Schlüssel lassen sich die gespeicherten Google-Zugänge nicht mehr lesen, alle
   müssten sich neu verbinden.
6. Jede Person öffnet **Kalender → „Mit Google verbinden“**, wählt ihr Google-Konto und erlaubt den Zugriff. Danach läuft der
   Abgleich alle 4 Minuten (höchstens 5 Minuten Verzögerung). „Google trennen“ widerruft den Zugang und entfernt die
   gespiegelten Google-Termine aus dem HQ (eigene HQ-Termine bleiben, auch in Google).

**Wer bestimmt bei einem Termin?** Im HQ angelegte Termine bestimmt das HQ (Änderungen und Löschen gehen nach Google; Änderungen
nur in Google werden nicht übernommen). Aus Google gelesene Termine bestimmt Google (im HQ nur lesbar, „nur dort änderbar“).
Das HQ lädt nie Gäste ein und verschickt über Google keine Mails. Andere im Team sehen fremde Google-Termine nur als
„Beschäftigt“.

**Probleme:** „Der Zugang zu Google ist abgelaufen“ → Kalender → „Neu verbinden“. Kein Refresh-Token / „keinen dauerhaften Zugang“ →
unter [myaccount.google.com/permissions](https://myaccount.google.com/permissions) den Zugriff von „Prepped HQ“ entfernen und neu verbinden.
Fehler des Abgleichs stehen im Worker-Log: `docker compose logs hq-worker`.

## 9c. YouTube direkt anbinden (Alex, einmalig, ohne Buffer)

Ohne diese Schritte gehen YouTube-Posts weiter über Buffer. **Stand: gegen echtes YouTube nicht getestet** (nur gegen ein nachgebautes Google).
Den ersten Test bitte mit einem Video, das du danach wieder löschst (es wird privat hochgeladen und erst zum Termin öffentlich).

**Google-Prüfung:** Nicht nötig. Laut Google-Doku (geprüft 28.12.2026) sind Videos aus nicht geprüften Projekten nicht mehr auf „privat“
beschränkt. Ein Audit braucht man nur für mehr als das Standardkontingent (100 Uploads pro Tag, ein Upload kostet 1 Einheit).

1. In **demselben Google-Cloud-Projekt wie beim Kalender** (Abschnitt 9) unter **APIs & Dienste → Bibliothek → „YouTube Data API v3“ → Aktivieren.**
2. **OAuth-Zustimmungsbildschirm:** Bereich `https://www.googleapis.com/auth/youtube.force-ssl` hinzufügen. Den Modus auf **„In Produktion“**
   stellen. Bleibt er auf „Test“, läuft der Zugang nach 7 Tagen ab. Google zeigt beim Verbinden die Warnseite „nicht verifiziert“:
   „Erweitert → Weiter“.
3. **Anmeldedaten → deine OAuth-Client-ID → Autorisierte Weiterleitungs-URIs:** zusätzlich eintragen (genau so, ohne Schrägstrich am Ende):

   ```
   https://team.prepped.at/api/youtube/callback
   ```

4. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` und `HQ_VERSCHLUESSELUNG_SCHLUESSEL` stehen schon in der `.env` (Abschnitt 9); mehr ist nicht nötig.
5. **Social Media → „YouTube verbinden“** (nur Owner), mit dem Google-Konto anmelden, dem der Prepped-Kanal gehört. Danach geht jeder freigegebene
   YouTube-Post mit **genau einem Video** direkt zu YouTube: privat hochgeladen, mit Termin, YouTube schaltet ihn zum Termin öffentlich.
   „Trennen“ widerruft den Zugang, YouTube-Posts gehen dann wieder über Buffer.

**Lange Videos:** Format „Langvideo (YouTube)“ wählen. Es geht nur auf YouTube (oder LinkedIn), bekommt kein „#Shorts“, der Titel darf höchstens
100 Zeichen haben. Genau ein Video, dazu höchstens ein Bild: Das wird das Vorschaubild (PNG oder JPEG bis 2 MB; YouTube erlaubt eigene
Vorschaubilder nur bei per Telefon bestätigten Kanälen, sonst steht ein Hinweis am Post und das Video bleibt geplant). Das Video kommt am
besten aus der Videodatenbank (bis 300 MB, „Video aus der Videodatenbank anhängen“); direkt am Post sind nur 50 MB möglich. Die Übergabe läuft
beim Klick und dauert bei großen Videos länger. Bleibt ein Kanal bei „wird übergeben“ hängen (Neustart mitten im Upload), „Planung zurückziehen“
setzt ihn zurück. Die Regeln für Inhalt und Aufbau stehen im HQ-Wissen unter „Social: YouTube-Langvideos“.

**Selbst posten für Personen:** Team & Zugänge → Person öffnen → „Darf Social-Posts selbst freigeben“ (nur Owner). Deren Posts gehen
beim Klick auf „Zur Freigabe schicken“ gleich an Buffer oder YouTube. Der Owner bekommt jedes Mal eine Meldung, alles steht im Protokoll.

**Probleme:** „Tageslimit erreicht“ → am nächsten Tag noch einmal „An Buffer übergeben“ (der Knopf heißt so, gilt auch für YouTube).
„Zugang abgelaufen oder widerrufen“ → Social Media → „Neu verbinden“. Das Video wird als „Nicht für Kinder“ markiert; falls YouTube das
anders einstuft, ändert man es in YouTube Studio.

## 9b. HQ als App auf dem Handy (ab Etappe 12)

Das HQ ist eine **installierbare Web-App** (PWA). Nichts am Server einzurichten, nur `https://team.prepped.at` muss über HTTPS laufen.

- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“ (oder „Zum Startbildschirm“).
- **iPhone (Safari):** Teilen → „Zum Home-Bildschirm“.
- **Rechner (Chrome/Edge):** Symbol „Installieren“ in der Adressleiste.

Das App-Symbol ist das Prepped-Zeichen (`public/icons/`, erzeugt mit `npx tsx scripts/pwa-icons.ts`, nur nötig, wenn sich das Logo ändert).
Ohne Internet zeigt die App „Keine Verbindung“ (`public/offline.html`). **Es werden bewusst keine Daten, Seiten oder Chats im Gerät
gespeichert** (`public/sw.js` legt nur diese eine Hinweisseite ab). Push-Benachrichtigungen gibt es nicht (siehe „Ideen für später“ in `docs/PLAN.md`).
Der Service Worker wird nie zwischengespeichert (`Cache-Control: no-store` für `/sw.js`), eine neue Version greift beim nächsten Öffnen.
**Ungeprüft:** Installation auf einem echten Android-Gerät und iPhone; im Browser wurden Manifest, Symbole, Anmeldung des Service Workers und die Offline-Seite automatisch geprüft.

## 10. Probleme

| Was | Tun |
|---|---|
| `/api/gesund` antwortet 503 | `docker compose logs hq-db hq-app`: meist falsches `POSTGRES_PASSWORD` in `.env` oder Datenbank noch am Starten |
| `team.prepped.at` zeigt keine Seite | Eingang/DNS prüfen: PR im Prepped-Repo gemergt? `A`-Eintrag gesetzt? |
| Update bleibt aus | `cat backups/.update-status`, `tail backups/auto-update.log`; gibt es das Image zum Commit? (GitHub → Packages) |
| Prepped ist langsam | `docker stats`: Wenn der RAM knapp ist, `APP_MEM`/`WORKER_MEM` in `.env` senken oder zweiten Server nehmen |

## 11. Mail-Server (Stalwart, ab Etappe 7)

Der Mail-Server läuft getrennt vom HQ im Ordner `mail/` (eigenes Compose-Projekt `prepped-mail`). Die komplette Schritt-für-Schritt-
Anleitung steht in [`mail/README.md`](../mail/README.md): Oracle-Ports (25, 465, 587, 993), DNS (A, PTR, SPF, DKIM, DMARC,
autoconfig, SRV), TLS, Relay über Brevo, Tests (mail-tester, Gmail, Spark) und der Umzug von World4You.

Kurz:

- Starten: `cd mail && docker compose up -d`. Verwaltung nur über SSH-Tunnel auf `127.0.0.1:8080`.
- Neue `.env`-Werte im HQ: `STALWART_URL`, `STALWART_ADMIN_TOKEN`, `BREVO_API_KEY`, `BREVO_SMTP_USER`, `BREVO_SMTP_PASSWORT`
  (leere Vorlage in `.env.example`). Ohne sie zeigt die Seite „Postfach“ klar „Mail-Server nicht verbunden“.
- Einmalig: `docker compose run --rm hq-app node_modules/.bin/tsx scripts/mail-einrichten.ts` (Domain, Relay, DNS-Ausgabe).
- Der Worker holt alle 60 Sekunden neue Mails (`docker compose logs hq-worker`). Fehler stehen an der Adresse unter „Adressen & Signaturen“.
- Backup: das Volume `stalwart-daten` ist NICHT im HQ-Backup (`scripts/backup.sh`). Vor dem Umzug von World4You ein eigenes Backup einplanen.
- Docker-Netz: Stalwart tritt dem HQ-Netz `prepped-hq_default` bei (`HQ_NETZ`), das HQ erreicht es als `http://stalwart:8080`.
  Das HQ erreicht Prepped über das Netz `prepped_default` (`PREPPED_NETZ`) als `http://weiche:3000`. `scripts/deploy.sh` trägt
  dafür `COMPOSE_FILE=docker-compose.yml:docker-compose.prepped-netz.yml` in die `.env` ein, aber nur, wenn das Netz existiert.
  Heißt das Prepped-Netz am Server anders (`docker network ls`), `PREPPED_NETZ=<name>` in die `.env` schreiben.

## 12. GitHub für Releases anbinden (Alex, einmalig, ab Etappe 10)

Ohne Token zeigt „Releases“ den Hinweis „GitHub ist noch nicht verbunden“. Mit Token liest das HQ die gemergten PRs und Tags von
`PuffyBooy/Prepped` (nur lesen, alle 5 Minuten).

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → „Generate new token“.
2. Resource owner `PuffyBooy`, „Only select repositories“ → `Prepped`. Rechte: **Pull requests: Read-only** und **Contents: Read-only**
   (sonst nichts). Ablauf z. B. 1 Jahr und im Kalender eintragen.
3. Token in die `.env` am Server als `GITHUB_TOKEN=…`, danach `docker compose up -d` (Container neu starten). Unter Releases
   „Jetzt bei GitHub prüfen“. Der Aufruf gegen das echte GitHub ist noch nicht getestet: Meldet die Seite einen Fehler, steht dort der Grund.

**GitHub-Einladungen und wartende PRs (Etappe 22):** Beim Hinzufügen einer Person kann das HQ sie bei GitHub ins Repository einladen
(`PUT /repos/{repo}/collaborators/{name}`, Recht „push“). Dafür ein zweites Fine-grained Token: Repositories `Prepped` und `prepped-hq`,
Recht **Administration: Read and write** (GitHub bietet dafür kein kleineres Recht), als `GITHUB_EINLADUNG_TOKEN` in die `.env`. Ohne ihn
bekommt die einladende Person nach dem Anlegen des Kontos einen Hinweis und lädt von Hand ein (GitHub › Repo › Settings › Collaborators).
Die Liste „Wartet auf deine Freigabe“ (Releases) liest offene PRs mit `GITHUB_TOKEN` (zusätzlich Recht „Pull requests: Read“ auf `prepped-hq`),
sonst mit dem Einladungs-Token. **Empfehlung:** Im Prepped-Repo die Regel für `main` (und `sacre`) auf **1 Freigabe** stellen und dich in die
Bypass-Liste eintragen, damit Mitarbeitende ihre PRs nicht selbst mergen können.

Der Wochenbericht braucht nichts Zusätzliches: Die Mail geht über Brevo (wie die Einladungen), ohne Brevo gibt es nur #general und die Druckansicht.

## 13. Mehrere Installationen (Sacré Coeur, ab Etappe 15b)

Das HQ kann neben prepped.at weitere Prepped-Installationen lesen (eigene Datenbank, derselbe Code). Bisher: **Sacré Coeur** (`sacrecoeur.prepped.at`).
Ohne `SC_HQ_SCHLUESSEL` gibt es sie im HQ nicht (kein Umschalter, kein Abgleich). Sobald zwei Installationen eingerichtet sind, erscheint auf den Seiten
Zahlen, Server & Status, Prepped-Nutzer, Meldungen, Schulen, Umfragen und Roadmap & Wünsche oben ein Umschalter „Installation“.

1. Im **Admin von Sacré Coeur** (Sicherheit) einen HQ-Schlüssel ausstellen (wie bei prepped.at, Schnittstelle `/api/intern/hq/*`).
2. Am Server in `~/prepped-hq/.env` eintragen: `SC_HQ_SCHLUESSEL=…`. Den Schlüssel nie weitergeben und nie ins Repo.
3. Adresse: Läuft Sacré Coeur als eigenes Compose-Projekt mit dem Netz `sacrelernen_default`, erledigt `scripts/deploy.sh` den Rest (HQ tritt dem Netz bei und trägt
   `SC_INTERN_URL_DOCKER` ein). Heißt das Netz anders, `SC_NETZ=…` in die `.env`. Ohne Netz gilt `SC_INTERN_URL` (Standard `http://127.0.0.1:3010`).
4. `docker compose up -d` (oder auf das nächste Auto-Update warten). Danach unter „Server & Status“ mit dem Umschalter auf Sacré Coeur prüfen: Es zeigt dort die Zahlen
   dieser Installation oder den Grund, warum es nicht geht (z. B. „Prepped lehnt den Schlüssel ab“).

Hinweise:
- Der Worker gleicht jede eingerichtete Installation alle 5 Minuten ab (eigener Schlüssel, eigener Zwischenspeicher). Fällt eine aus, laufen die anderen weiter.
- Aktionen (Konto sperren, Meldung entscheiden, Notfall-Einsicht, Zugang verlängern) gehen immer an die **gewählte** Installation; das Protokoll nennt sie.
- Neue Schulen, die in der prepped.at-Datenbank angelegt werden (Admin → Schulen, eigene Subdomain), erscheinen automatisch in den Schul-Zahlen von prepped.at im HQ.
  Nur eine ganz eigene Installation mit eigener Datenbank braucht einen Eintrag in `lib/integrationen/installationen.ts` (Kennung, Name, Namen der `.env`-Werte) und einen Schlüssel.

