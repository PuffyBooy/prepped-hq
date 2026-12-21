---
titel: Mail: Stalwart, Brevo und Postfach
bereich: technik
---
# Mail: Stalwart, Brevo und Postfach

Zusammenfassung von `docs/MAIL.md` im HQ-Repo (Stand 17.12.2026). Es gibt einen **eigenen Mail-Server (Stalwart)**; die ältere Aussage „kein eigener Mail-Server“ im Entwurf gilt nicht mehr.

## Ziel

- Postfächer `@prepped.at` laufen selbst gehostet und sind im HQ steuerbar (anlegen, Zugriff, Signatur, Weiterleitung).
- Wichtigste Anforderung: Jedes Postfach ist per **IMAP** mit Spark, Apple Mail oder dem Handy verbindbar.
- Die HQ-Seite „Postfach“ zeigt Mails aller freigegebenen Adressen sowie Feedback, Meldungen und Wünsche aus Prepped in einem Eingang.

## Bausteine

| Teil | Wahl | Grund |
|---|---|---|
| Mail-Server | Stalwart 1.x (ein Container) | IMAP, JMAP, SMTP, Spamfilter, DKIM, Verwaltungs-API |
| Ausgehend | Brevo SMTP-Relay (austauschbar) | Oracle Cloud sperrt ausgehend Port 25; Brevo gratis bis 300 Mails/Tag |
| Eingehend | Port 25 direkt an Stalwart | MX zeigt auf `mail.prepped.at` |
| HQ zu Stalwart | JMAP und Verwaltungs-API | schneller und einfacher als IMAP für eine Web-App |
| Geräte zu Stalwart | IMAP 993, SMTP-Submission 465/587 | Spark, Apple Mail |

Alternativen nur, wenn Brevo nicht passt: Amazon SES, Postmark.

## Server-Checkliste (Etappe 7)

1. Ordner `mail/` mit eigener Compose-Datei, Verwaltungsoberfläche nur lokal (über SSH-Tunnel).
2. Oracle-Ports öffnen: 25, 465, 587, 993 (nicht 143/110). Vorher prüfen, ob eingehend Port 25 bei der Tenancy funktioniert.
3. TLS-Zertifikat für `mail.prepped.at`. Der gemeinsame Eingang darf diese Adresse nicht beanspruchen.
4. Relay für ausgehende Mails auf Brevo stellen.
5. DNS: A-Eintrag und Reverse-DNS, MX (erst beim Umzug), **ein** SPF-Eintrag inklusive Brevo, DKIM (Brevo und Stalwart mit verschiedenen Selektoren), DMARC erst `p=none`, nach 2 Wochen `p=quarantine`, optional autoconfig und SRV.
6. Tests: mail-tester mindestens 9/10; Gmail und Outlook landen im Posteingang.

## Umzug von World4You

Nicht dringend. Reihenfolge: Adressen in Stalwart anlegen, Mails je Postfach mit `imapsync` kopieren, MX umstellen (TTL vorher auf 300), nach 48 Stunden nochmal `imapsync`, dann alte Postfächer kündigen, Spark und Apple Mail umstellen. Bis dahin kann das HQ die alten Postfächer per IMAP lesen und über Brevo senden.

## Im HQ

- Der Worker holt neue Mails alle 60 Sekunden per JMAP und ordnet sie über Message-ID und In-Reply-To einem Gespräch zu. JMAP-Push ist noch nicht gebaut.
- Antworten gehen über Stalwart und Brevo mit der Absender-Adresse und Signatur des Gesprächs. Die gesendete Mail liegt auch im IMAP-Ordner „Gesendet“.
- Status, Zuständige, Notizen und Kategorien leben nur in der HQ-Datenbank.
- Assistent „Neue Adresse“: Art (persönlich, Team, Alias), Personen, Signatur aus Vorlage, dann Anlegen in Stalwart, Absender bei Brevo, Eintrag in Team & Zugänge, Einrichtungs-Mail mit Einmal-Link (7 Tage, die Person setzt ihr Passwort selbst), Apple-Mail-Profil und Spark-Anleitung. Alles wird protokolliert.
- Spark und Apple Mail speichern die Signatur selbst. Beim Senden aus dem HQ kommt sie automatisch, in Spark gibt es den Knopf „Signatur kopieren“.

## Stand der Technik und offene Annahmen

- Die Anbindung ist **nicht gegen einen echten Stalwart oder Brevo geprüft**. Tests laufen gegen einen Mock.
- Zu prüfen: Darf der Admin-Zugang die Postfächer anderer Konten lesen und in deren Namen senden? Ändert eine neue Zugangsdaten-Liste das Passwort? Nimmt Brevo einen Absender auf einer authentifizierten Domain ohne Bestätigung an? Das Apple-Mail-Profil ist auf keinem Gerät ausprobiert.
- Es fehlen: „Kopie weiterleiten“ (bräuchte Sieve) und „Adresse deaktivieren“.
- Die Adresse des Gründers sieht nur der Owner, auch Admins nicht.

## Sicherheit und Speicherdauer

- Admin-Token, Brevo-Zugang und API-Schlüssel nur in der `.env`. Das HQ speichert keine Postfach-Passwörter.
- Zugriff auf eine Adresse nur laut Zugriffsliste.
- Mails von Eltern und Schüler:innen enthalten Personendaten: in Listen Adressen kürzen, nichts davon in den Wochenbericht oder über MCP ohne Rolle „Support“.
- Erledigte Gespräche werden nach 24 Monaten gelöscht.

Fertig, wenn: eine Mail an die Support-Adresse erscheint im HQ und in Spark, die Antwort kommt bei Gmail im Posteingang an (SPF, DKIM, DMARC bestanden) und eine neue Adresse ist in unter 2 Minuten per IMAP verbindbar.
