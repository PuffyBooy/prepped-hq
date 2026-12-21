---
titel: Prepped: Technische Sicherheit im Überblick
bereich: technik
---
# Prepped: Technische Sicherheit im Überblick

Zusammenfassung von `docs/sicherheit.md` und `SECURITY.md` im Prepped-Repo. Verbindlich für Nutzer:innen ist die Datenschutzerklärung in der App; diese Seite erklärt die Technik dahinter.

## Anmeldung und Geheimnisse

- Passwörter nur als argon2id-Hash. Login auch per Einmal-Code oder Passkey; Zwei-Faktor (TOTP) freiwillig, mit Ersatzcodes. Bewusst keine Pflicht für Admins, damit der einzige Admin sich nicht aussperrt; die Sicherheits-Ampel empfiehlt es.
- Geheimnisse stehen nur in `.env` auf dem Server (Rechte 600), nie im Git.
- Sensible Werte (SMTP-Zugang, KI-Schlüssel, Inhalte der Mail-Warteschlange) liegen mit AES-256-GCM verschlüsselt in der Datenbank. Tokens für „Passwort vergessen“ nur als Hash.
- Ein neuer Hauptschlüssel lässt sich per Knopf oder Skript einführen (Backup, kurzer Halt, Umschlüsselung, alle abgemeldet). Wird der Schlüssel von Hand geändert, sind die verschlüsselten Werte nicht mehr lesbar.
- Die Sicherheits-Ampel im Admin zeigt 2FA der Admins, HTTPS, Updates, fail2ban, SSH nur mit Schlüssel, Firewall, Backup außer Haus und Alter des Hauptschlüssels.

## Schutz vor Angriffen

- **fail2ban** sperrt Adressen nach falschen SSH-Logins, wiederholten Fehlanmeldungen und Zugriffen auf typische Lücken-Adressen.
- **Bot-Schutz** ohne Fremddienst: signierte Rechenaufgabe (Proof-of-Work) und unsichtbares Feld bei öffentlichen Formularen.
- **Rate-Limits** für Login, Registrierung, Passwort vergessen, KI-Aufrufe, Mails und API gesamt (Antwort 429).
- **Eingaben** prüft jede Server-Funktion am Anfang (Typ, Länge, erlaubte Werte), danach zod-Schemas.
- **XSS:** Nutzertexte erscheinen immer als Text; Markdown ohne rohes HTML und ohne Bilder; Links nur http(s); Content-Security-Policy mit Nonce.
- **Uploads:** feste Endungsliste, Inhaltsprüfung der ersten Bytes, Größenlimits, zufälliger Dateiname außerhalb von `public/`, Auslieferung nur mit Login- und Rechteprüfung.
- **HTTPS überall:** Umleitung, HSTS ein Jahr, sichere Cookies, strenge Header (CSP, Frame-Schutz, nosniff, Referrer-Policy, Permissions-Policy).
- **Row-Level-Security** als zweite Absicherung auf persönlichen Tabellen (Tutor-Chats, Abgaben, Mitschriften, KI-Verbrauch). Tutor-Chats sieht auch der Admin nicht.
- Abhängigkeiten: Dependabot jeden Montag, `npm audit` in der CI.

## KI und Prompt-Injection

- Eigene Anweisungen stehen nur im System-Feld; Fragen und hochgeladene Dokumente kommen in markierten Blöcken und gelten als Daten.
- Antworten der KI gelten als nicht vertrauenswürdig: nie ausgeführt, nie als HTML eingefügt; Seiten und Pläne müssen ein festes Schema erfüllen und erscheinen vor der Übernahme in einer Vorschau.
- Der Tutor-Verlauf kommt aus der Datenbank, nicht aus dem Browser.

## Sicherheitslücken melden

- Nie in öffentlichen GitHub-Issues, sondern an die Kontaktadresse im Impressum von prepped.at: was betroffen ist, wie man es nachstellt, was ein Angreifer tun könnte. Antwort meist innerhalb weniger Tage; Zeit für die Behebung geben und beim Testen nicht auf fremde Daten zugreifen.
- Unterstützt wird nur der aktuelle Stand von `main` und der Schul-Installationen. Nicht im Umfang: physischer Zugriff, Social Engineering, Überlastungsangriffe, Scanner-Berichte ohne reproduzierbares Problem.

## Mitarbeit am Code

Der Code ist öffentlich einsehbar, aber **nicht Open Source**. Pull Requests von außen werden nur nach Absprache übernommen; Fehler und Ideen als Issue oder über den Feedback-Knopf. Intern: Typecheck und Lint ohne Warnungen, neues Verhalten bekommt einen Playwright-Test, Datenbankänderungen laufen über Migrationen, jeder PR läuft vor dem Merge durch die Checks.
