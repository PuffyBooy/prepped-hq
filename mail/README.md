# Mail-Server (Stalwart) einrichten

Für Alex. Alles hier ist **noch nicht an einem echten Server ausprobiert**. Gehe Schritt für Schritt vor und prüfe nach
jedem Schritt die Zeile „Prüfen“. Hintergrund: `docs/MAIL.md`. Ausgehende Mails laufen über Brevo (Relay), eingehende
kommen direkt bei Stalwart an.

Du brauchst: Zugang zum Oracle-Server (SSH), Oracle-Cloud-Konsole, World4You (DNS), das Brevo-Konto.

## 1. Oracle Cloud: Ports freigeben

Eingehend müssen 25, 465 und 993 offen sein. Port 587 hat Stalwart in dieser Einrichtung keinen Listener (Test: Connection refused), Spark und Apple Mail nutzen 465. 143 und 110 bleiben zu.

1. Oracle-Konsole, Netzwerk, dein Subnetz, Security List: Regeln für TCP **25, 465, 993** (Quelle `0.0.0.0/0`).
2. Auf dem Server (`iptables`, Oracle-Images sperren sonst zusätzlich):

   ```bash
   for p in 25 465 993; do sudo iptables -I INPUT -p tcp --dport $p -j ACCEPT; done
   sudo netfilter-persistent save
   ```

3. **Prüfen:** von einem anderen Rechner (nicht vom Server) `telnet <Server-IP> 25`. Kommt „Connected“, ist Port 25
   offen. Wenn nicht: Oracle sperrt Port 25 bei manchen Konten. Dann beim Oracle-Support die Freigabe verlangen und
   mir Bescheid sagen. Ohne Port 25 gibt es keinen Mail-Empfang.

## 2. DNS vorbereiten (World4You)

Zuerst nur diese zwei Einträge, damit der Server einen Namen hat:

| Typ | Name | Wert |
|---|---|---|
| A | `mx.prepped.at` | Server-IP |
| PTR (Reverse-DNS) | Server-IP | `mx.prepped.at` (in der Oracle-Konsole an der IP einstellen, nicht bei World4You) |

**Achtung: `mail.prepped.at` NICHT anfassen.** Der MX von `prepped.at` zeigt heute auf `mail.prepped.at`, und das liegt bei
World4You (81.19.149.80). Wer diesen Eintrag auf den Oracle-Server legt, leitet sofort alle Mails ins Leere. Der neue Server
heißt darum `mx.prepped.at`. Den MX stellst du **erst beim Umzug** um (Schritt 9), sonst landen Mails im neuen leeren Server.

Gibt es `mx.prepped.at` schon (z. B. durch einen Wildcard-Eintrag), ist nichts anzulegen. Prüfen, dass er auf die Server-IP zeigt.

**Prüfen:** `dig +short mx.prepped.at` zeigt die Server-IP, `dig +short -x <Server-IP>` zeigt `mx.prepped.at.`.

## 3. Stalwart starten

```bash
cd ~/prepped-hq/mail          # Pfad wie bei deinem HQ
docker compose up -d
docker logs stalwart 2>&1 | grep -A8 'bootstrap mode'
```

Im Log steht ein **Einmal-Passwort** für den Admin. Wer lieber ein eigenes Passwort will: Datei `mail/.env` aus
`mail/.env.example` kopieren, `STALWART_RECOVERY_ADMIN=admin:<dein Passwort>` eintragen, `docker compose up -d --force-recreate`.
Danach die Zeile wieder löschen.

Die Verwaltung ist **nur lokal** erreichbar. Von deinem Rechner aus:

```bash
ssh -L 8080:127.0.0.1:8080 <benutzer>@<server>
```

Dann im Browser `http://127.0.0.1:8080/admin`. Den Assistenten durchgehen: Hostname `mx.prepped.at`, Domain
`prepped.at`, beim Log-Ziel „Console“ wählen. Zum Schluss `docker restart stalwart`.

**Prüfen:** `docker ps` zeigt `stalwart` als „Up“.

## 3b. Anmeldung nach dem Assistenten (ohne die Verwaltung ins Internet zu stellen)

Nach dem Assistenten geht die Anmeldung nur noch über `https://mx.prepped.at/admin` mit `admin@prepped.at` (Meldung sonst:
„Die Anwendung ist auf diesem Server nicht registriert“). Stalwarts HTTPS-Port ist dafür nur lokal veröffentlicht (`127.0.0.1:8443`).
Am Mac, nur solange du in der Verwaltung arbeitest:

1. `echo '127.0.0.1 mx.prepped.at' | sudo tee -a /etc/hosts`
2. `sudo ssh -i /Users/<du>/.ssh/<schluessel> -L 443:127.0.0.1:8443 ubuntu@<Server-IP>` (sudo, weil der Mac Port 443 sonst nicht erlaubt; Schlüssel mit vollem Pfad)
3. Browser `https://mx.prepped.at/admin`, `admin@prepped.at` und das Passwort aus dem Assistenten. Bis das Zertifikat da ist, zeigt der Browser eine Warnung (Stalwart nutzt ein eigenes Zertifikat), die bei dieser Verbindung in Ordnung ist.
4. **Danach den hosts-Eintrag wieder löschen:** `sudo sed -i '' '/mx.prepped.at/d' /etc/hosts`. Sonst gehen Spark und Mail am Mac ins Leere.

Plan B, wenn das nicht klappt: Recovery-Modus (`STALWART_RECOVERY_MODE=1`, `STALWART_RECOVERY_ADMIN=admin:<passwort>` in `mail/.env`,
`docker compose up -d --force-recreate`, Verwaltung über `http://127.0.0.1:8080/admin`). Dabei laufen keine Mail-Dienste. Danach beide Zeilen wieder entfernen.
Nicht an einem echten Server ausprobiert.

## 4. Zertifikat (TLS)

Port 80 und 443 gehören dem gemeinsamen Eingang (Caddy). Stalwart holt sein Zertifikat darum per **HTTP-01**: Der Eingang
reicht unter `http://mx.prepped.at` nur `/.well-known/acme-challenge/` an Stalwart (127.0.0.1:8080) weiter, alles andere dort ist 404.

1. Den Eingang aktualisieren (Prepped-PR „Eingang: ACME-Bestätigung für den Mail-Server“, nach dem Merge):
   `cp ~/Prepped/eingang/Caddyfile ~/eingang/Caddyfile && cd ~/eingang && docker compose up -d --force-recreate`
   (Auto-Update fasst den Eingang nicht an). Prüfen: `curl -i http://mx.prepped.at/.well-known/acme-challenge/test` antwortet 404 von Stalwart, nicht von Caddy ("Nicht gefunden" ist die Antwort für alles andere).
2. Stalwart-Admin (Tunnel, siehe Schritt 3): Einstellungen, Domänen, `prepped.at`, Zertifikatsverwaltung **Automatisch**,
   ACME-Anbieter Let's Encrypt, Challenge **HTTP-01**. Bei den Namen (SAN) **nur `mx.prepped.at`** eintragen. Standardmäßig
   stehen dort auch `autoconfig`, `autodiscover` und `mta-sts`, und ein fehlender Eintrag lässt die ganze Bestellung scheitern.
   Zuerst mit dem Staging-Anbieter versuchen, dann auf Produktion umstellen.
3. Bestellung anstoßen: im Admin unter Aufgaben `AcmeRenewal` für die Domäne ausführen.

**Prüfen:** `openssl s_client -connect mx.prepped.at:993 -servername mx.prepped.at </dev/null | head` zeigt ein
gültiges Zertifikat. Noch nicht an einem echten Server ausprobiert.

## 5. Schlüssel für das HQ

1. Im Stalwart-Admin einen API-Schlüssel für den Admin anlegen (Verwaltung, Konten, API-Schlüssel).
2. In der `.env` des HQ (am Server, nie im Repo) eintragen:

   ```
   STALWART_URL=http://stalwart:8080
   STALWART_ADMIN_TOKEN=<der Schlüssel>
   BREVO_API_KEY=<Brevo, Einstellungen, SMTP & API, API-Schlüssel>
   BREVO_SMTP_USER=<Brevo SMTP-Login>
   BREVO_SMTP_PASSWORT=<Brevo SMTP-Schlüssel>
   ```

   Stalwart und das HQ teilen ein Docker-Netz: `mail/docker-compose.yml` hängt Stalwart zusätzlich ins Netz
   `prepped-hq_default` (änderbar mit `HQ_NETZ`), dort heißt der Container `stalwart`. Darum `http://stalwart:8080`.
   Das HQ muss dafür vorher laufen (das Netz entsteht beim ersten `docker compose up` im HQ-Ordner).
3. `docker compose up -d` im HQ-Ordner, damit die Werte gelesen werden.

## 6. Domain und Relay über das HQ eintragen

```bash
docker compose run --rm hq-app node_modules/.bin/tsx scripts/mail-einrichten.ts
```

(lokal: `npm run mail:einrichten`). Das Skript legt die Domain an, trägt Brevo als Weg für ausgehende Mails ein
(`smtp-relay.brevo.com`, Port 587, STARTTLS) und druckt die DNS-Einträge, die Stalwart haben möchte (DKIM-Schlüssel
von Stalwart eingeschlossen). Es zeigt nie ein Passwort.

**Prüfen:** Es endet ohne Fehlermeldung. Wenn es „lehnt den Admin-Schlüssel ab“ meldet, Schritt 5 wiederholen.

## 7. DNS für Zustellung (World4You)

| Typ | Name | Wert | Hinweis |
|---|---|---|---|
| TXT (SPF) | `prepped.at` | **Übergang bis zum Umzug:** `v=spf1 include:spf.w4ymail.at include:spf.brevo.com ~all`. **Nach dem Umzug:** `v=spf1 include:spf.brevo.com mx -all` | **Nur ein** SPF-Eintrag (heute gibt es keinen). `spf.w4ymail.at` ist der SPF-Eintrag der World4You-Mailserver (`mail25.world4you.com`), damit Mails, die du und Diego noch über World4You senden, nicht durchfallen. Den SPF-Vorschlag aus der Ausgabe von Schritt 6 nicht zusätzlich anlegen |
| TXT (DKIM Brevo) | `brevo1._domainkey` usw. | aus Brevo, „Domains“ (laut Plan schon gesetzt) | bleibt |
| TXT (DKIM Stalwart) | Name aus der Ausgabe von Schritt 6 | Wert aus der Ausgabe | anderer Selector als Brevo |
| TXT (DMARC) | `_dmarc.prepped.at` | `v=DMARC1; p=none; rua=mailto:<Berichtsadresse>` | nach 2 Wochen ohne Probleme `p=quarantine` |
| CNAME | `autoconfig.prepped.at` | `mx.prepped.at` | Komfort für Thunderbird |
| CNAME | `autodiscover.prepped.at` | `mx.prepped.at` | Komfort für Outlook |
| SRV | `_imaps._tcp.prepped.at` | `0 1 993 mx.prepped.at.` | |
| SRV | `_submissions._tcp.prepped.at` | `0 1 465 mx.prepped.at.` | |

Danach im HQ unter „Adressen & Signaturen“ eine Adresse anlegen (Assistent „Neue Adresse“). Brevo verlangt, dass
jeder Absender freigegeben ist; das HQ legt ihn dort an.

## 8. Testen

1. <https://www.mail-tester.com>: Testadresse notieren, aus dem HQ (Antwort auf ein Gespräch) oder aus Spark an sie
   senden. **Ziel: mindestens 9/10.**
2. Eine Mail an eine Gmail- und eine Outlook-Adresse senden: kommt sie im Posteingang an, nicht im Spam? Im Gmail-Menü
   „Original anzeigen“: SPF, DKIM und DMARC müssen „PASS“ zeigen.
3. Eine Mail von außen an `support@prepped.at` schicken (geht erst nach dem Umzug, Schritt 9, oder über einen Test mit
   einer eigenen Test-Adresse): erscheint sie im HQ unter Postfach?
4. Spark: neue Adresse mit IMAP `mx.prepped.at:993` (SSL), SMTP `mx.prepped.at:465` (SSL) verbinden. Ziel: unter
   2 Minuten.

Solange diese Punkte nicht bestanden sind, **bleibt die Etappe 7 in `docs/PLAN.md` offen.**

## 9. Umzug von World4You (später, nicht dringend)

1. Alle Adressen im HQ anlegen (Assistent).
2. Mails je Postfach mit `imapsync` kopieren (World4You nach `mx.prepped.at`).
3. TTL des MX-Eintrags vorher auf 300 Sekunden senken, dann MX auf `mx.prepped.at` stellen.
4. Nach 48 Stunden `imapsync` noch einmal für Nachzügler, danach die World4You-Postfächer kündigen.
5. Spark/Apple Mail umstellen (Einrichtungs-Mail aus dem HQ).

## Wenn etwas nicht geht

| Was | Tun |
|---|---|
| Port 25 von außen zu | Schritt 1, Oracle-Support wegen Port 25 |
| Mails landen im Spam | SPF/DKIM/DMARC prüfen (Schritt 7, 8), PTR gesetzt? |
| HQ zeigt „Stalwart nicht erreichbar“ | Schritt 5, `docker logs stalwart` |
| HQ zeigt am Postfach eine Fehlermeldung beim Abholen | Der Admin-Schlüssel darf evtl. fremde Postfächer nicht lesen (Annahme in `docs/MAIL.md`): sag mir Bescheid |
| Passwort vergessen (Stalwart-Admin) | `STALWART_RECOVERY_ADMIN` setzen, Container neu erstellen, danach Zeile löschen |
