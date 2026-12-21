---
titel: Prepped: Server, Auto-Update und Backups
bereich: technik
---
# Prepped: Server, Auto-Update und Backups

Zusammenfassung der Betriebs-Doku im Prepped-Repo (`docs/betrieb.md`, `docs/server-zwei-installationen.md`, `docs/server-image-von-github.md`). Für das HQ gilt Ähnliches, siehe „Betrieb: Server, Backup und Auto-Update“.

## Installationen auf dem Server

- Auf einem Server (Oracle Cloud, 1 CPU, rund 6 GB Arbeitsspeicher) laufen zwei Installationen nebeneinander: das neue Prepped (Zweig `main`, prepped.at) und Sacré Coeur (Zweig `sacre-coeur`). Dazu kommen HQ und Mail-Server.
- Jede Installation hat eigene Container, Datenbank, Geheimnisse, Backups und eigenes Auto-Update. Alles, was es nur einmal geben darf, hängt am Installationsnamen.
- Vorne sitzt **ein gemeinsamer Eingang** (Caddy, Ports 80/443). Er verteilt nach Adresse, holt Zertifikate „on demand“ nur für erlaubte Adressen und sperrt `/api/intern/*` von außen.
- Gebaut wird nie gleichzeitig (gemeinsame Sperre). Am besten baut GitHub das Image und der Server lädt es nur herunter.
- Arbeitsspeicher: Grenzen je Container sind Obergrenzen. Bei knappem Speicher in der `.env` senken oder erhöhen und neu deployen.

## Erstinstallation (Kurzfassung)

1. Ubuntu-Server mit Domain; DNS-Eintrag auf die Server-IP. Ohne Domain gibt es kein HTTPS und damit keinen sicheren Login.
2. Oracle: TCP 80 und 443 in der Security List und in den internen Firewall-Regeln freigeben.
3. Repo klonen, Setup-Skript ausführen (Docker, Firewall, Caddy; Datenbank-Passwort und Login-Geheimnis werden zufällig erzeugt und nur in `.env` gespeichert).
4. `scripts/deploy.sh` starten, Admin-Konto mit Skript anlegen, im Admin Klassen-Code und optional den KI-Zugang einrichten.
5. Bei vorhandenem nginx: eigenes Skript legt nur eine neue Konfiguration für die Prepped-Domain an.

## Automatisch aktualisieren

- Der Server prüft alle 2 Minuten auf GitHub. Ein neuer Stand auf `main` wird erst eingespielt, wenn die Tests für genau diesen Commit grün sind (nach 3 Stunden ohne Testlauf wird trotzdem eingespielt, mit Vermerk im Protokoll).
- Ablauf: Datenbank sichern, neue Version nebenher starten, erst wenn sie auf `/api/gesund` antwortet, schaltet die „Weiche“ (kleiner Caddy) um. Startet sie nicht, läuft die alte weiter. Die vorige Version bleibt als Image für den Rückweg.
- Admin → Einstellungen → Updates: automatisch oder nur auf Knopfdruck, „Zurück zur vorigen Version“ (Daten bleiben, Migrationen sind nur Ergänzungen) und ein **Testsystem** mit entschärften Daten (keine Namen, Mails, Chats, Abgaben; KI und Mail aus).
- Am Server außer der `.env` nichts an Dateien ändern, sonst scheitert `git pull`.

## Backups

- Nächtlich zwischen 2 und 5 Uhr (Server-Pflege) oder per cron. Datenbank-Backups bleiben standardmäßig 14 Tage; große Datei-Sicherungen werden sparsam gehalten.
- Empfohlen: Backup auf einen zweiten Server per SSH (eingeschränkter Schlüssel, der geheime Teil verlässt den Server nie) und zusätzlich stündlich verschlüsselt mit restic. **Das restic-Passwort getrennt vom Server aufbewahren**, ohne es ist die Sicherung nicht lesbar.
- Lückenlose Sicherung: Die Datenbank archiviert ihre Änderungen; jede Nacht entsteht eine Grundsicherung. Damit lässt sich jeder Zeitpunkt der letzten 8 Tage wiederherstellen. Jede Nacht wird die Sicherung testweise in einen Wegwerf-Container eingespielt und geprüft.
- Wiederherstellen per Skript (zeigt ohne Dateinamen die vorhandenen Backups, sichert vorher den jetzigen Stand).

## Überwachung

- Von außen: ein Prüfdienst auf `/api/gesund` (HTTP-Monitor) und ein Heartbeat, den der Worker alle 5 Minuten meldet. Fällt der ganze Server aus, kann Prepped selbst keine Mail mehr schicken.
- Fehler-Sammler: Sentry oder ein kompatibler Dienst mit Datenstandort EU. Es gehen nur Fehler mit Stacktrace, Route ohne Abfrage-Teil und Browser raus, keine Namen, Mails, IPs oder Eingaben. Sitzungsaufzeichnung nur mit Einwilligung „Statistik“.
- Alltagsbefehle: Container-Status, Logs von App und Caddy, Neustart; „Passwort vergessen“ löst die Person selbst über die Seite; Admin-Passwort per Skript am Server.
- Inaktive Konten (24 Monate ohne Anmeldung) werden nach einer Vorwarn-Mail frühestens nach 30 Tagen gelöscht.
