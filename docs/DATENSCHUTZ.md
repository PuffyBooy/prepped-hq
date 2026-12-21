# Datenschutz – Prepped HQ

**Stand 20.12.2026. ENTWURF.** Dieses Dokument beschreibt, was das HQ technisch tut. Es ist **keine Rechtsberatung** und
**nicht juristisch geprüft**. Bevor Externe oder das Team damit arbeiten, prüft Alex (oder jemand mit Rechtskenntnis) die
Abschnitte 1 bis 8 und 10 (Rechtsgrundlagen, Auftragsverarbeitung, Verzeichnis der Verarbeitungstätigkeiten, Datenschutzhinweis
an das Team). Wo etwas noch nicht gebaut ist, steht es ausdrücklich dabei.

Grundlage in der Technik: `docs/ARCHITEKTUR.md`, `docs/PREPPED-SCHNITTSTELLE.md`, `docs/MAIL.md`. Die Zahlen unten (Fristen, Dauern)
stammen aus dem Code (`lib/jobs/aufraeumen.ts`, `lib/protokoll.ts`, `lib/ki/regeln.ts`, `lib/zahlen-regeln.ts`).

## 1. Zwei getrennte Welten

- **Prepped** (prepped.at) hat die Konten der Schüler:innen, viele davon **minderjährig**. Dort liegen Lernseiten, Tutor-Chats
  und Uploads. Das ist die sensible Welt.
- **Das HQ** (team.prepped.at) ist die interne Plattform für das Team: eigene Datenbank, eigene Konten, eigener Login.
  **Ein Prepped-Konto öffnet das HQ nicht und umgekehrt.** Cookies gelten nur für `team.prepped.at`.
- Aus Prepped kommen ins HQ nur **Zahlen, Konten-Basisdaten, Schul-Anfragen, Meldungen (ohne Inhalt) und Wünsche**.
  Lernseiten, Tutor-Chats und Uploads von Schüler:innen sind im HQ **nie** sichtbar. Einzige Ausnahme: die Notfall-Einsicht
  (Abschnitt 5).

## 2. Was das HQ speichert, wo und wie lange

„Wer sieht es“ meint Personen im HQ mit passender Rolle (Abschnitt 4). Alle Daten liegen in der HQ-Datenbank (PostgreSQL auf
Alex' Server in Frankfurt, nur intern erreichbar) oder im HQ-Dateien-Volume, außer wo ein Dienst genannt ist.

| Was | Inhalt | Wie lange | Wer sieht es |
|---|---|---|---|
| Team-Konten | Name, E-Mail, Rolle, Passwort (nur als Hash), 2FA-Schlüssel und Passkeys (verschlüsselt bzw. als öffentlicher Schlüssel), Farbe, Status, Ablaufdatum bei Externen | solange das Konto besteht; Externe werden am Ablaufdatum automatisch gesperrt | Owner, Admin; jede Person ihr eigenes Konto |
| Sitzungen | Gerät, grober Ort, letzte Nutzung | 14 Tage Gültigkeit, abgelaufene löscht der Aufräum-Job täglich | die Person selbst, Owner, Admin |
| Einladungen | E-Mail, Rolle, Bereiche, Hash des Links | Link 7 Tage gültig; abgelaufene werden bei der nächsten Aufräumrunde unbrauchbar | Owner, Admin |
| Protokoll (Admin-Aktionen) | wer, was, Ziel, Zeit (Rolle ändern, Zugang entziehen, Einsicht, Löschen, Senden nach außen, KI-Aufrufe) | **12 Monate**, dann automatisch gelöscht | Owner, Admin |
| Anmelde-Bremse | IP-Adresse und Zeitpunkt der Versuche (gegen Raten) | 24 Stunden | nur das System |
| Chat | Nachrichten, Threads, Reaktionen, Dateien (bis 50 MB), gespeicherte Nachrichten | bis jemand sie löscht; es gibt **keine automatische Löschung**. Offen: Soll es eine geben? (Abschnitt 9) | Mitglieder des Kanals bzw. der Direktnachricht. Private Kanäle und DMs sehen weder Owner noch Admin ohne Mitgliedschaft. |
| Aufgaben, Projekte, Kalender, Fristen | Titel, Texte, Zuständige, Termine (Spiegel aus Google) | bis gelöscht | je nach Rolle und Bereich; Externe nur, was ihnen zugewiesen ist |
| Postfach (Mail) | Gespräche und Nachrichten der Adressen @prepped.at, Kategorie, Priorität, Zuständige; Mails von Eltern, Schüler:innen und Schulen enthalten Personendaten | **erledigte Gespräche 24 Monate**, dann automatisch gelöscht; offene bleiben | Personen mit Zugriff auf die jeweilige Adresse (`alex@` nur Alex). Der Mail-Server (Stalwart) speichert Postfächer getrennt; sie sind nicht im HQ-Backup. |
| Social Media | Posts, Ideen, Kommentare, Kennzahlen aus Buffer, Grafiken | bis gelöscht | Rolle Social Media, Extern nur zugewiesene Posts |
| Marken-Ordner, Wissen | Logos, Vorlagen, Wissensseiten mit allen Fassungen | bis gelöscht | je Rolle; Wissensseiten je nach „sichtbar für“ |
| Meldungen, Schulen, Wünsche, Umfragen | Art, Grund, Melder-Rolle, Schule, Zeit; Schul-Kontakte und Verlauf; Wünsche anonym; Umfrage-Ergebnisse | Meldungen: nur Verweise auf Prepped, nie der Inhalt. Umfragen: Antworten anonym, **12 Monate** (Regel aus Prepped, Umsetzung in Prepped). Schul-Kontakte bis gelöscht | Support, Admin, Owner |
| Prepped-Zahlen | zwischengespeicherte Summen (Konten, aktiv, Lernseiten, KI-Kosten) | rollierend, nur Summen, nie Personen | Rollen mit Bereich „Zahlen“ |
| Prepped-Nutzer | **nichts als Kopie**: nur Verweis-IDs (`prepped_konto_ref` usw.); Basisdaten werden bei jedem Öffnen live aus Prepped gelesen | Verweise bis das Gespräch bzw. die Aufgabe gelöscht ist | Support, Admin, Owner |
| Notfall-Einsicht | wer, Konto-Verweis, Grund (mindestens 10 Zeichen), Beginn, Ablauf | Teil des Protokolls (12 Monate); auch Prepped protokolliert | Owner |
| Datenschutz-Anfragen | Verweis und Fristen (30 Tage) | bis erledigt | Owner, Admin |
| KI-Verbindungen | OAuth-Zugang je Person (Token nur als Hash, Zugriff 60 Minuten, Erneuerung 30 Tage), Einstellungen | bis „Trennen“ oder Ablauf; Clients ohne Verbindung nach 7 Tagen | die Person selbst, Owner |
| KI-Protokoll | jeder Aufruf der eigenen KI (Werkzeug, Ergebnis-Art, nie Mail- oder Chat-Inhalte) | **12 Monate** | die Person selbst, Owner |
| KI-Entwürfe | Aufgabe, Social-Post oder Mail-Antwort als Entwurf | unentschiedene verfallen nach **14 Tagen** (Inhalt wird gelöscht); nach „Bestätigen“ gelten die Regeln des jeweiligen Bereichs | die Person, deren KI es war; Owner |
| Zugänge | **Liste**, wer wo Zugang hat (Dienst, Rolle dort, seit, bis). **Keine Passwörter.** | bis gelöscht | Owner, Admin |
| Zugangsdaten zu Diensten | Google-Token (verschlüsselt mit `HQ_VERSCHLUESSELUNG_SCHLUESSEL`) | bis „Trennen“ | nur das System, nie sichtbar |
| Backups | verschlüsselte Sicherung der Datenbank und der Dateien | **14 Nächte** am Server (AES-256 mit `BACKUP_PASSPHRASE`); Offsite-Kopie: Dauer wie bei Prepped, **noch nicht festgelegt** | nur Alex am Server |

Bewusst **nicht** gespeichert: Passwörter fremder Dienste, Lernseiten/Tutor-Chats/Uploads von Schüler:innen,
Nutzungsdaten von Personen unter 14, Kopien von Prepped-Personendaten, Inhalte von Meldungen.

## 3. Datenflüsse nach außen

Das HQ sendet nach außen **nur nach Bestätigung durch einen Menschen** (Mail, Social-Post, Chat-Nachricht über KI) und
protokolliert es.

| Dienst | Wofür | Welche Daten gehen hin |
|---|---|---|
| Brevo (Relay) | ausgehende Mails (Einladungen, Passwort-Link, Antworten aus dem Postfach, Wochenbericht) | Empfänger, Betreff, Text; Brevo ist dafür Auftragsverarbeiter |
| Stalwart (eigener Mail-Server, derselbe Server) | Postfächer @prepped.at | Mails; kein Fremddienst |
| Google Kalender | Termine abgleichen, je Person verbunden | Termin-Titel, Zeiten; nie Gäste, keine Mails über Google |
| Buffer | Social-Posts planen | nur Text und Hashtags, keine Personendaten |
| GitHub | Releases lesen | nur Lesen aus `PuffyBooy/Prepped`, nichts geht hin außer der Anfrage |
| Sentry, PostHog (EU) | Fehler Top 5, Trichter lesen | nur Lesen von Summen; PostHog in Prepped nur mit Zustimmung und nie unter 14 |

Das HQ hat **keine eingebaute KI** und ruft nie Anthropic, OpenAI oder Ähnliche von sich aus auf (Abschnitt 6).

## 4. Wer sieht was (Rollen)

Rechte werden **am Server bei jeder Anfrage** geprüft, nicht nur im Menü versteckt (`lib/rechte.ts`). Stufen je Bereich: voll,
lesen, keins. Kurz:

- **Owner** (Alex): alles, dazu die Sonderrechte, die nicht übertragbar sind: Notfall-Einsicht, Konto in Prepped löschen oder
  exportieren, Rollen ändern, 2FA-Pflicht, erlaubte KIs festlegen. Auch der Owner sieht private Kanäle und DMs nur als Mitglied.
- **Admin**: Team, Zugänge, Bereiche; keine Sonderrechte des Owners.
- **Entwicklung, Support, Social Media**: nur ihre Bereiche (Support z. B. Postfach, Meldungen, Prepped-Nutzer ohne private Inhalte;
  Social Media bekommt die Seite Prepped-Nutzer nicht zu sehen).
- **Extern** (z. B. Grafik): sieht **nur, was ihr ausdrücklich zugewiesen ist**, hat ein Ablaufdatum, kann keinem Kanal beitreten und
  keine Direktnachrichten beginnen.
- **Nur lesen**: sieht freigegebene Bereiche, ändert nichts.
- Eigene Rollen sind möglich; die Matrix steht unter Team & Zugänge → Rechte.

## 5. Notfall-Einsicht in private Inhalte von Prepped

- Standard: gesperrt. Niemand im HQ sieht Lernseiten, Tutor-Chats oder Uploads.
- Ausnahme: **nur der Owner**, mit **Pflicht-Grund** (mindestens 10 Zeichen), **zeitlich begrenzt** (Standard 30 Minuten,
  höchstens 120), jederzeit beendbar.
- Die Einsicht steht im **HQ-Protokoll und im Prepped-Protokoll**. Das HQ zeigt selbst nie Inhalte, sondern nur den Verweis
  (der Inhalt öffnet sich im Prepped-Admin).
- Gedacht für echte Notfälle (z. B. Gefahr für ein Kind, behördliche Anfrage), nie für Neugier oder Qualitätskontrolle.
  Offen: Soll jemand außer Alex das dürfen? Empfehlung: niemand (Frage 3 in `docs/PLAN.md`).

## 6. KI-Zugriffe über MCP („KI verbinden“)

- Jede Person kann **ihr eigenes** Claude oder ChatGPT mit dem HQ verbinden. Das HQ selbst enthält keine KI.
- Die KI hat nie mehr Rechte als die Person: Stufe = Rolle ∩ Rechte der Rolle für KI ∩ eigene Einschränkung. Das wird bei **jedem**
  Aufruf neu aus der Datenbank berechnet; „Trennen“ und Owner-Einstellungen wirken sofort.
- **Lesen** nur in diesen Bereichen: Aufgaben, Kalender, Wissen, Social Media, Fristen, und aus dem Postfach nur Betreff, Kategorie,
  Priorität und Status (keine Texte, keine Absender). **Nie:** Chat (private Kanäle und DMs), Zahlen, Prepped-Nutzer, Meldungen,
  Schulen, Team, Server.
- **Schreiben nur als Entwurf**: Aufgabe, Social-Post, interne Mail-Notiz. Erst die Bestätigung durch einen Menschen macht daraus
  etwas. **Die KI sendet nie eine Mail.**
- Jeder Aufruf steht im KI-Protokoll (12 Monate) und im allgemeinen Protokoll, ohne Inhalte aus Mails oder Chats.
- **Wichtig für das Team:** Was die eigene KI aus dem HQ liest, geht an den Anbieter dieser KI (z. B. Anthropic, OpenAI) und
  unterliegt deren Bedingungen und dem Konto der Person. Darum: nichts mit Personendaten von Schüler:innen oder Eltern in eine private
  KI-Unterhaltung kopieren, auch wenn es technisch ginge. Wer das Konto der KI privat führt, muss das wissen. **Rechtlich ungeklärt,
  siehe Abschnitt 9.**

## 7. Sicherheit (technische und organisatorische Maßnahmen, Auszug)

- Anmeldung mit Passwort (mindestens 12 Zeichen), Passkey, 2FA (TOTP), Pflicht-2FA vom Owner einschaltbar; Bremse gegen Raten.
- Einladungen statt Selbst-Registrierung; Externe mit Ablaufdatum; Sitzungen sichtbar und beendbar.
- Verbindung nur über HTTPS (gemeinsamer Eingang Caddy). Die Datenbank hat keinen offenen Port.
- Geheimnisse nur in `.env` am Server, nie im Repo; Zugangsdaten in der Datenbank verschlüsselt.
- Backups verschlüsselt; Wiederherstellung geprüft mit `scripts/restore-test.sh` (siehe `docs/BETRIEB.md`).
- Jede Admin-Aktion im Protokoll (12 Monate).
- **Die App speichert beim Installieren auf dem Handy nichts Inhaltliches:** Der Service Worker legt nur eine Offline-Hinweisseite ab,
  keine Seiten, keine Chats, keine Daten (`public/sw.js`).
- Barrierefreiheit wird mit axe automatisch in jedem CI-Lauf geprüft (`e2e/a11-barrierefreiheit.spec.ts`).

## 8. Rechte der Betroffenen

- **Team-Mitglieder:** Auskunft, Berichtigung, Löschung des eigenen HQ-Kontos über Alex. Ein gelöschtes Konto bleibt in
  Protokoll-Einträgen als Name erhalten, bis diese nach 12 Monaten ablaufen. Chat-Nachrichten einer gelöschten Person: **Regel offen**
  (Abschnitt 9).
- **Schüler:innen und Eltern:** Anfragen laufen über die Datenschutz-Anfragen (Frist 30 Tage, Identität nur über die Konto-Mail;
  unter 14 über die Eltern-Mail). Export und Löschung von Prepped-Konten sind im HQ **noch nicht** gebaut (bis dahin Knopf „Im
  Prepped-Admin öffnen“).

## 9. Offen (vor der Nutzung durch das Team klären, Alex)

1. **Juristische Prüfung** dieses Entwurfs, Rechtsgrundlagen je Verarbeitung (Vertrag, berechtigtes Interesse, Einwilligung).
2. **Auftragsverarbeitungsverträge** mit Brevo, Buffer, Google, GitHub, Sentry, PostHog, Hosting (Oracle) und den KI-Anbietern,
   soweit Personendaten fließen.
3. **Verzeichnis der Verarbeitungstätigkeiten** und, ob eine **Datenschutz-Folgenabschätzung** nötig ist (Minderjährige, Notfall-Einsicht).
4. **Chat:** automatische Löschung nach X Monaten? Was passiert mit Nachrichten ausgeschiedener Personen?
5. **Backups:** Dauer der Offsite-Kopie und Löschung von Betroffenen-Daten aus Sicherungen (14 Nächte am Server, Offsite offen).
6. **Private KI-Konten:** darf Personendaten aus dem HQ in eine private KI gelangen? Empfehlung: nur Firmen-Konten der Anbieter mit
   Auftragsverarbeitung, sonst im HQ die Rechte der Rolle für KI auf „keins“ oder „lesen“ für Bereiche ohne Personendaten.
7. **Datenschutzhinweis und Verpflichtung zur Vertraulichkeit** für Externe (Grafik) und das Team (Vorlage unten) unterschreiben lassen.

## 10. Datenschutzhinweis für das Team (Vorlage, juristisch zu prüfen)

> **Hinweis zum Umgang mit Daten im Prepped HQ**
>
> Das HQ ist die interne Plattform von Prepped. Du hast ein Konto, damit du deine Arbeit erledigen kannst. Bitte beachte:
>
> 1. **Nur das Nötige.** Du siehst nur, was deine Rolle braucht. Versuche nicht, andere Wege zu Daten zu finden.
> 2. **Schüler:innen schützen.** Viele Nutzer:innen von Prepped sind minderjährig. Lernseiten, Tutor-Chats und Uploads sind im HQ nicht
>    sichtbar und bleiben es. Schreibe keine Namen, Noten oder Gesundheitsdaten von Schüler:innen in Chat, Aufgaben oder Wissen, wenn es
>    nicht anders geht. Mails von Eltern und Schulen enthalten Personendaten: nicht weiterleiten, nicht kopieren, nicht in andere Dienste einfügen.
> 3. **Keine Passwörter weitergeben.** Das HQ speichert keine Passwörter fremder Dienste; die Seite „Zugänge“ ist nur eine Liste. Richte 2FA
>    oder einen Passkey ein.
> 4. **Eigene KI mit Vorsicht.** Wenn du deine KI mit dem HQ verbindest, sieht der Anbieter, was sie liest. Gib ihr keine Inhalte mit
>    Personendaten von Schüler:innen oder Eltern. Die KI legt nur Entwürfe an; du prüfst und bestätigst.
> 5. **Protokoll.** Admin-Aktionen und KI-Aufrufe werden 12 Monate protokolliert, damit nachvollziehbar ist, wer was getan hat.
> 6. **Verlust oder Verdacht melden.** Gerät verloren, Passwort verraten oder falsche Mail gesendet: sofort Alex melden (er kann deine
>    Sitzungen beenden). Je früher, desto besser; Datenschutzvorfälle müssen innerhalb von 72 Stunden bewertet werden.
> 7. **Wenn du gehst.** Dein Konto wird gesperrt (bei Externen automatisch am Ablaufdatum). Nimm keine Daten mit.
>
> Deine eigenen Daten im HQ (Name, E-Mail, Rolle, Sitzungen, Protokoll-Einträge) kannst du bei Alex erfragen, berichtigen oder löschen lassen.
