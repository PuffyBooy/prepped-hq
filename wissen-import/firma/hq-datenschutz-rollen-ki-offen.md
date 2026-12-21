---
titel: Datenschutz im HQ: Rollen, Notfall-Einsicht, KI und offene Punkte
bereich: firma
---
# Datenschutz im HQ: Rollen, Notfall-Einsicht, KI und offene Punkte

Zusammenfassung von `docs/DATENSCHUTZ.md` (Abschnitte 4 bis 10), Stand 20.12.2026. Entwurf, nicht juristisch geprüft.

## Wer sieht was

Rechte werden am Server bei jeder Anfrage geprüft, nicht nur im Menü versteckt. Stufen je Bereich: voll, lesen, keins.

- **Owner:** alles, dazu die nicht übertragbaren Sonderrechte (Notfall-Einsicht, Konto in Prepped löschen oder exportieren, Rollen ändern, 2FA-Pflicht, erlaubte KIs festlegen). Auch der Owner sieht private Kanäle und Direktnachrichten nur als Mitglied.
- **Admin:** Team, Zugänge, Bereiche, aber keine Sonderrechte des Owners.
- **Entwicklung, Support, Social Media:** nur die eigenen Bereiche. Support sieht Postfach, Meldungen und Prepped-Nutzer ohne private Inhalte; Social Media sieht die Prepped-Nutzer-Seite nicht.
- **Extern** (z. B. Grafik): nur ausdrücklich Zugewiesenes, mit Ablaufdatum, kein Beitritt zu Kanälen, keine Direktnachrichten.
- **Nur lesen:** freigegebene Bereiche ansehen. Eigene Rollen sind möglich (Matrix unter Team & Zugänge → Rechte).

## Notfall-Einsicht in private Prepped-Inhalte

- Standard: gesperrt. Niemand im HQ sieht Lernseiten, Tutor-Chats oder Uploads.
- Ausnahme nur für den Owner, mit Pflicht-Grund (mindestens 10 Zeichen), zeitlich begrenzt (Standard 30 Minuten, höchstens 120), jederzeit beendbar.
- Die Einsicht steht im HQ-Protokoll und im Prepped-Protokoll. Das HQ zeigt nie Inhalte, nur den Verweis in den Prepped-Admin.
- Gedacht für echte Notfälle (Gefahr für ein Kind, behördliche Anfrage), nie für Neugier oder Qualitätskontrolle. Empfehlung: niemand außer dem Owner.

## KI-Zugriffe über MCP

- Jede Person kann ihr eigenes Claude oder ChatGPT mit dem HQ verbinden. Das HQ enthält selbst keine KI.
- Die KI hat nie mehr Rechte als die Person. Die Stufe wird bei jedem Aufruf neu berechnet; „Trennen“ und Owner-Einstellungen wirken sofort.
- Lesen nur in Aufgaben, Kalender, Wissen, Social Media, Fristen und im Postfach nur Betreff, Kategorie, Priorität und Status. **Nie:** Chat, Zahlen, Prepped-Nutzer, Meldungen, Schulen, Team, Server.
- Schreiben nur als Entwurf (Aufgabe, Social-Post, interne Notiz), bis ein Mensch bestätigt. Die KI sendet nie eine Mail. Seit Etappe 15 sind für Aufgaben auch Einstellungen „automatisch“ möglich (mit Rückgängig), nie nach außen.
- **Wichtig fürs Team:** Was die eigene KI aus dem HQ liest, geht an den Anbieter dieser KI und unterliegt dessen Bedingungen. Keine Personendaten von Schüler:innen oder Eltern in eine private KI-Unterhaltung kopieren, auch wenn es technisch ginge. Rechtlich ungeklärt.

## Rechte der Betroffenen

- **Team-Mitglieder:** Auskunft, Berichtigung und Löschung des eigenen Kontos über den Owner. Ein gelöschtes Konto bleibt in Protokoll-Einträgen als Name erhalten, bis diese nach 12 Monaten ablaufen. Regel für Chat-Nachrichten gelöschter Personen: offen.
- **Schüler:innen und Eltern:** Anfragen laufen über die Datenschutz-Anfragen (Frist 30 Tage, Identität über die Konto-Mail, unter 14 über die Eltern-Mail). Export und Löschung von Prepped-Konten sind im HQ noch nicht gebaut; bis dahin der Knopf „Im Prepped-Admin öffnen“.

## Offen vor der Nutzung durch das Team

1. Juristische Prüfung des Entwurfs und Rechtsgrundlagen je Verarbeitung (Vertrag, berechtigtes Interesse, Einwilligung).
2. Auftragsverarbeitungsverträge mit Brevo, Buffer, Google, GitHub, Sentry, PostHog, Hosting und den KI-Anbietern, soweit Personendaten fließen.
3. Verzeichnis der Verarbeitungstätigkeiten; ist eine Datenschutz-Folgenabschätzung nötig (Minderjährige, Notfall-Einsicht)?
4. Chat: automatische Löschung nach X Monaten? Was passiert mit Nachrichten ausgeschiedener Personen?
5. Backups: Dauer der Offsite-Kopie, Löschung von Betroffenen-Daten aus Sicherungen.
6. Private KI-Konten: Empfehlung, nur Firmen-Konten der Anbieter mit Auftragsverarbeitung zuzulassen, sonst die KI-Rechte der Rolle auf „keins“ oder „lesen“ ohne Personendaten stellen.
7. Datenschutzhinweis und Verpflichtung zur Vertraulichkeit für Externe und Team unterschreiben lassen.

## Merkpunkte für das Team (Vorlage, juristisch zu prüfen)

1. Nur das Nötige ansehen; keine Umwege zu Daten suchen.
2. Schüler:innen schützen: keine Namen, Noten oder Gesundheitsdaten in Chat, Aufgaben oder Wissen. Mails von Eltern und Schulen nicht weiterleiten, kopieren oder in andere Dienste einfügen.
3. Keine Passwörter weitergeben; 2FA oder Passkey einrichten.
4. Eigene KI mit Vorsicht: Der Anbieter sieht, was sie liest. Die KI legt Entwürfe an, ein Mensch prüft und bestätigt.
5. Admin-Aktionen und KI-Aufrufe werden 12 Monate protokolliert.
6. Verlust oder Verdacht (Gerät weg, Passwort verraten, falsche Mail) sofort dem Owner melden; Datenschutzvorfälle müssen innerhalb von 72 Stunden bewertet werden.
7. Beim Ausscheiden wird das Konto gesperrt; keine Daten mitnehmen.
