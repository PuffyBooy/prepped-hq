# Mail-Server (Stalwart) einrichten

Für Alex. Alles hier ist **noch nicht an einem echten Server ausprobiert**. Gehe Schritt für Schritt vor und prüfe nach
jedem Schritt die Zeile „Prüfen“. Hintergrund: `docs/MAIL.md`. Ausgehende Mails laufen über Brevo (Relay), eingehende
kommen direkt bei Stalwart an.

Du brauchst: Zugang zum Oracle-Server (SSH), Oracle-Cloud-Konsole, World4You (DNS), das Brevo-Konto.

## 1. Oracle Cloud: Ports freigeben

Eingehend müssen 25, 465, 587 und 993 offen sein. 143 und 110 bleiben zu.

1. Oracle-Konsole, Netzwerk, dein Subnetz, Security List: Regeln für TCP **25, 465, 587, 993** (Quelle `0.0.0.0/0`).
2. Auf dem Server (`iptables`, Oracle-Images sperren sonst zusätzlich):

   ```bash
   for p in 25 465 587 993; do sudo iptables -I INPUT -p tcp --dport $p -j ACCEPT; done
   sudo netfilter-persistent save
   ```

3. **Prüfen:** von einem anderen Rechner (nicht vom Server) `telnet <Server-IP> 25`. Kommt „Connected“, ist Port 25
   offen. Wenn nicht: Oracle sperrt Port 25 bei manchen Konten. Dann beim Oracle-Support die Freigabe verlangen und
   mir Bescheid sagen. Ohne Port 25 gibt es keinen Mail-Empfang.

## 2. DNS vorbereiten (World4You)

Zuerst nur diese zwei Einträge, damit der Server einen Namen hat:

| Typ | Name | Wert |
|---|---|---|
| A | `mail.prepped.at` | Server-IP |
| PTR (Reverse-DNS) | Server-IP | `mail.prepped.at` (in der Oracle-Konsole an der IP einstellen, nicht bei World4You) |

**MX** (`prepped.at` zeigt auf `mail.prepped.at`) stellst du **erst beim Umzug** um (Schritt 9), sonst landen Mails
im neuen leeren Server.

**Prüfen:** `dig +short mail.prepped.at` zeigt die Server-IP, `dig +short -x <Server-IP>` zeigt `mail.prepped.at.`.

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

Dann im Browser `http://127.0.0.1:8080/admin`. Den Assistenten durchgehen: Hostname `mail.prepped.at`, Domain
`prepped.at`, beim Log-Ziel „Console“ wählen. Zum Schluss `docker restart stalwart`.

**Prüfen:** `docker ps` zeigt `stalwart` als „Up“.

## 4. Zertifikat (TLS)

Im Admin unter dem Hostnamen `mail.prepped.at` das Zertifikat automatisch per ACME holen lassen (Let's Encrypt).
Das braucht den A-Eintrag aus Schritt 2 und erreichbare Ports. Der gemeinsame Eingang (Caddy) darf `mail.prepped.at`
nicht für eine Web-App verwenden.

**Prüfen:** `openssl s_client -connect mail.prepped.at:993 -servername mail.prepped.at </dev/null | head` zeigt ein
gültiges Zertifikat.

## 5. Schlüssel für das HQ

1. Im Stalwart-Admin einen API-Schlüssel für den Admin anlegen (Verwaltung, Konten, API-Schlüssel).
2. In der `.env` des HQ (am Server, nie im Repo) eintragen:

   ```
   STALWART_URL=http://127.0.0.1:8080
   STALWART_ADMIN_TOKEN=<der Schlüssel>
   BREVO_API_KEY=<Brevo, Einstellungen, SMTP & API, API-Schlüssel>
   BREVO_SMTP_USER=<Brevo SMTP-Login>
   BREVO_SMTP_PASSWORT=<Brevo SMTP-Schlüssel>
   ```

   Die HQ-App läuft im Docker-Netz. Damit sie Stalwart auf `127.0.0.1:8080` des Servers erreicht, braucht der
   hq-app-Container Host-Netzwerkzugang oder die Adresse `http://host.docker.internal:8080` (mit
   `extra_hosts: ["host.docker.internal:host-gateway"]`). Das ist **noch nicht ausprobiert**: sag mir Bescheid, ich
   passe die `docker-compose.yml` des HQ dann an.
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
| TXT (SPF) | `prepped.at` | `v=spf1 include:spf.brevo.com mx -all` | **Nur ein** SPF-Eintrag: bestehende zusammenführen, nicht zweimal anlegen |
| TXT (DKIM Brevo) | `brevo1._domainkey` usw. | aus Brevo, „Domains“ (laut Plan schon gesetzt) | bleibt |
| TXT (DKIM Stalwart) | Name aus der Ausgabe von Schritt 6 | Wert aus der Ausgabe | anderer Selector als Brevo |
| TXT (DMARC) | `_dmarc.prepped.at` | `v=DMARC1; p=none; rua=mailto:<Berichtsadresse>` | nach 2 Wochen ohne Probleme `p=quarantine` |
| CNAME | `autoconfig.prepped.at` | `mail.prepped.at` | Komfort für Thunderbird |
| CNAME | `autodiscover.prepped.at` | `mail.prepped.at` | Komfort für Outlook |
| SRV | `_imaps._tcp.prepped.at` | `0 1 993 mail.prepped.at.` | |
| SRV | `_submission._tcp.prepped.at` | `0 1 587 mail.prepped.at.` | |

Danach im HQ unter „Adressen & Signaturen“ eine Adresse anlegen (Assistent „Neue Adresse“). Brevo verlangt, dass
jeder Absender freigegeben ist; das HQ legt ihn dort an.

## 8. Testen

1. <https://www.mail-tester.com>: Testadresse notieren, aus dem HQ (Antwort auf ein Gespräch) oder aus Spark an sie
   senden. **Ziel: mindestens 9/10.**
2. Eine Mail an eine Gmail- und eine Outlook-Adresse senden: kommt sie im Posteingang an, nicht im Spam? Im Gmail-Menü
   „Original anzeigen“: SPF, DKIM und DMARC müssen „PASS“ zeigen.
3. Eine Mail von außen an `support@prepped.at` schicken (geht erst nach dem Umzug, Schritt 9, oder über einen Test mit
   einer eigenen Test-Adresse): erscheint sie im HQ unter Postfach?
4. Spark: neue Adresse mit IMAP `mail.prepped.at:993` (SSL), SMTP `mail.prepped.at:465` (SSL) verbinden. Ziel: unter
   2 Minuten.

Solange diese Punkte nicht bestanden sind, **bleibt die Etappe 7 in `docs/PLAN.md` offen.**

## 9. Umzug von World4You (später, nicht dringend)

1. Alle Adressen im HQ anlegen (Assistent).
2. Mails je Postfach mit `imapsync` kopieren (World4You nach `mail.prepped.at`).
3. TTL des MX-Eintrags vorher auf 300 Sekunden senken, dann MX auf `mail.prepped.at` stellen.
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
