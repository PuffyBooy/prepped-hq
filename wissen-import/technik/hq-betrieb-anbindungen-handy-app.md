---
titel: Betrieb: Anbindungen und Handy-App
bereich: technik
---
# Betrieb: Anbindungen und Handy-App

Zusammenfassung der Abschnitte 9 bis 12 von `docs/BETRIEB.md` im HQ-Repo. Fehlt ein Schlüssel, zeigt das HQ einen ruhigen Hinweis („Google nicht eingerichtet“) statt eines Fehlers.

## Google Kalender (einmalig, ab Etappe 5)

Einrichtung durch den Owner in der Google Cloud Console:

1. Projekt anlegen und die Google Calendar API aktivieren.
2. OAuth-Zustimmungsbildschirm einrichten (Bereich `calendar`). Im Testmodus nur für eingetragene Testnutzer; Zugänge laufen dort nach 7 Tagen ab (dann „Neu verbinden“). Für Dauerbetrieb „veröffentlichen“, Google prüft den sensiblen Bereich.
3. OAuth-Client vom Typ „Webanwendung“ anlegen, als Weiterleitungs-URI die Callback-Adresse des HQ unter `/api/google/callback` eintragen (muss zu `HQ_URL` passen).
4. Client-ID und Client-Secret nur in die `.env` am Server eintragen, danach Container neu starten.
5. Jede Person verbindet sich selbst unter Kalender → „Mit Google verbinden“. Abgleich alle 4 Minuten.

Regeln:
- Im HQ angelegte Termine bestimmt das HQ (Änderungen und Löschen gehen nach Google). Aus Google gelesene Termine sind im HQ nur lesbar.
- Das HQ lädt nie Gäste ein und verschickt über Google keine Mails.
- Andere im Team sehen fremde Google-Termine nur als „Beschäftigt“.
- Der Verschlüsselungsschlüssel darf **nie geändert** werden, sonst müssen sich alle neu verbinden.
- Stand: gegen ein nachgebautes Google getestet, noch nicht gegen das echte. Beim ersten Verbinden mit einem Test-Termin prüfen.

Probleme: „Zugang abgelaufen“ → Kalender → „Neu verbinden“. Kein dauerhafter Zugang → Zugriff in den Google-Kontoberechtigungen entfernen und neu verbinden. Fehler stehen im Worker-Log.

## HQ als App auf dem Handy

- Das HQ ist eine installierbare Web-App (PWA); am Server ist nichts einzurichten, nur HTTPS.
- Android (Chrome): Menü → „App installieren“. iPhone (Safari): Teilen → „Zum Home-Bildschirm“. Rechner: Symbol „Installieren“ in der Adressleiste.
- Das Symbol ist das Prepped-Zeichen.
- **Es werden bewusst keine Daten, Seiten oder Chats im Gerät gespeichert.** Offline zeigt die App nur „Keine Verbindung“. Push-Benachrichtigungen gibt es nicht.
- Ungeprüft: Installation auf echten Android- und iPhone-Geräten.

## GitHub für Releases (einmalig, ab Etappe 10)

- Ohne Token zeigt „Releases“ „GitHub ist noch nicht verbunden“.
- Empfohlen: ein Fine-grained Token, nur für das Prepped-Repo, nur Leserechte auf Pull Requests und Contents, mit Ablaufdatum (im Kalender eintragen).
- Das HQ liest gemergte PRs und Tags alle 5 Minuten. Der Aufruf gegen das echte GitHub ist noch nicht getestet; bei Fehlern steht der Grund auf der Seite.
- Der Wochenbericht braucht nichts Zusätzliches. Die Mail geht über Brevo, ohne Brevo gibt es nur den Eintrag in #general und die Druckansicht.

## Mail-Server

Kurzüberblick und Besonderheiten (Docker-Netze, Backup-Lücke) stehen in „Mail: Stalwart, Brevo und Postfach“. Die vollständige Anleitung liegt im Repo unter `mail/README.md`.

## Docker-Netze zu Prepped und Stalwart

- Das HQ erreicht Prepped über das Docker-Netz von Prepped und den Dienst „weiche“; Stalwart tritt dem HQ-Netz bei.
- `scripts/deploy.sh` trägt die zusätzliche Compose-Datei nur ein, wenn das Prepped-Netz existiert. Heißt es anders, den Namen in der `.env` setzen.
