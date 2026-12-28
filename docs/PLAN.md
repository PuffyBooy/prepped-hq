# Bauplan – Prepped HQ

Stand 17.12.2026. Reihenfolge so gewählt, dass Alex nach jeder Etappe etwas Benutzbares hat. Jede Etappe = ein Branch
`etappe-<nr>-<kurzname>` + ein PR. Eine Etappe ist erst fertig, wenn **alle** Punkte unter „Fertig, wenn“ stimmen.
Inhalt der Seiten: `docs/SEITEN.md`. Technik: `docs/ARCHITEKTUR.md`. Aussehen: `entwurf/seiten/`.

Für jede Etappe gilt zusätzlich (wird nicht jedes Mal wiederholt):
- Hell und dunkel, Handybreite (390 px) ohne waagrechtes Scrollen, per Tastatur bedienbar.
- Rechte am Server geprüft und für jede Rolle getestet. Jede Admin-Aktion im Protokoll.
- Leerzustand, Ladezustand und Fehlerzustand für jede Liste.
- `lint`, `typecheck` und Tests grün in GitHub Actions. Keine Geheimnisse im Diff.
- Seed-Daten aus `entwurf/BRIEF.md`, damit man die Seite sofort sieht.

---

## Etappe 0 – Grundgerüst und Server

Stand 17.12.2026 (Branch `etappe-0-grundgeruest`). Haken nur dort, wo es lokal wirklich geprüft wurde (Mac mit
Colima/Docker, Postgres 17, Chrome über Playwright). Was nur am Server oder auf GitHub geprüft werden kann, bleibt offen.

- [x] Next.js 16 + TypeScript + ESLint, `npm run dev/build/lint/typecheck/test` (lint, typecheck, 13 Tests und Build
      laufen grün).
- [x] Docker Compose (`hq-app`, `hq-worker`, `hq-db`), Dockerfile (ARM + x86), `.env.example`, `.gitignore`.
      Image gebaut und den Stack mit `docker compose up` gestartet: alle drei Container „healthy“, die App läuft als
      Benutzer `node`, der Port nur auf 127.0.0.1. Gebaut wurde nur **arm64** (Apple-Chip, der Server ist ebenfalls
      ARM). x86 ist nicht gebaut, das Basis-Image `node:22-bookworm-slim` gibt es dafür.
- [x] Drizzle mit Migrationen, `npm run db:generate`, `npm run db:migrate`, `npm run seed`. Gegen Postgres 17
      geprüft, auch im Container. Migration und Seed liefen zweimal hintereinander ohne Fehler (Seed überschreibt
      nichts). Etappe 0 legt nur `einstellung` und `job` an, weitere Tabellen kommen mit ihrer Etappe. Die
      Job-Abholung des Workers (`FOR UPDATE SKIP LOCKED`) ist mit einem Test-Job geprüft.
- [x] Design-Grundlage: CSS-Variablen hell/dunkel, Inter + Inter Tight selbst gehostet, Prepped-Logo aus
      `lib/logo.ts` (Prepped-Repo) übernommen. Im Browser geprüft: hell und dunkel (folgt dem System, der Umschalter
      merkt sich die Wahl), 390 px ohne waagrechtes Scrollen, kein Aufruf an Google, Logo im dunklen Menü mit
      Papier-Schrift und Limetten-Funken.
- [x] Bausteine in `components/`: Seitenrahmen mit Menü (3 Gruppen, einklappbar), Kopfzeile (Brotkrume, Hell/Dunkel,
      eine Haupt-Aktion), H1 + Satz, Tabs (max. 5), Suchfeld + eingeklappter Filter, Tabelle, Seitenpanel, Dialog,
      Leerzustand, Status (Punkt + Wort), Avatar. Im Browser mit einer Wegwerf-Seite geprüft (danach gelöscht):
      Tabs mit Pfeiltasten, Filter klappt auf, Suche, Leerzustand, Panel und Dialog schließen mit Escape, Knopf und
      Klick daneben, die Tabelle scrollt auf 390 px nur in sich selbst. Der Ladezustand und der Fehlerzustand der
      Tabelle sind nur gebaut, nicht im Browser gesehen. Kein Axe-Lauf (kommt in Etappe 12).
- [x] `api/gesund` (prüft Datenbank): 200 mit Datenbank, 503 ohne (lokal und im Container).
- [ ] GitHub Actions: Tests + Image nach `ghcr.io/puffybooy/prepped-hq` (ARM). `.github/workflows/ci.yml` ist
      geschrieben, **noch nie gelaufen**. Der Haken folgt, wenn die Läufe nach dem Push grün sind.
- [ ] `docs/BETRIEB.md`: Server-Einrichtung Schritt für Schritt (Ordner `~/prepped-hq`, `.env`, erster Start,
      Auto-Update alle 2 Min. wie Prepped, Backups 03:30). Geschrieben. `backup.sh` ist lokal geprüft (der Dump
      lässt sich entschlüsseln und ist gültig). `deploy.sh` und `auto-update.sh` sind nur auf Syntax geprüft,
      **nicht am Server ausprobiert**, ebenso das Zurückspielen eines Backups.
- [ ] **PR im Prepped-Repo:** `team` zu den festen Subdomains in `app/api/intern/tls-erlaubt/route.ts`, Block
      `team.prepped.at → 127.0.0.1:3040` in `eingang/Caddyfile`. DNS-Eintrag `team` → Server (Alex).

**Fertig, wenn:** `https://team.prepped.at` zeigt eine leere HQ-Seite mit Menü im Prepped-Look (hell und dunkel),
`/api/gesund` antwortet 200, ein Push auf `main` ist nach wenigen Minuten automatisch live, und Prepped/Sacré Coeur
laufen unverändert weiter.

## Etappe 1 – Login, Team & Zugänge

Stand 17.12.2026 (Branch `etappe-1-login-team`). Haken nur dort, wo es lokal wirklich geprüft wurde: 79 Tests mit echter
Postgres-17-Datenbank und 15 Browser-Tests (Chrome über Playwright). GitHub Actions ist für diesen Branch noch nicht gelaufen.

- [x] better-auth: Passwort, Passkey, TOTP-2FA freiwillig (Hinweis nach Login), „Gerät 30 Tage vertrauen“,
      Passwort vergessen (Mail über Brevo-Relay, bis der Mail-Bereich steht).
      Im Browser durchgespielt: Anmelden mit Passwort, 2FA einrichten und mit Code bestätigen, Passkey (virtueller
      Authenticator) anlegen und damit anmelden, Hinweis „Richte 2FA ein“, „Gerät 30 Tage vertrauen“ (mit Haken kein Code
      mehr am selben Gerät, Cookie läuft etwa 30 Tage; ohne Haken wieder Code), Ersatzcode (gilt einmal),
      „Passwort vergessen“ mit Link aus der Mail (30 Minuten, nur einmal, altes Passwort gilt danach nicht mehr,
      unbekannte Adresse bekommt dieselbe Antwort ohne Mail). **Einschränkung:** Brevo ist nicht verbunden, die Mail
      wurde im Test aus einer Testdatei (`HQ_MAIL_TESTDATEI`) gelesen. Dass Brevo sie wirklich zustellt, ist ungeprüft.
- [x] `npm run owner:erstellen` legt Alex als Owner an (fragt Name, Mail und Passwort versteckt ab; lokal und im
      Container geprüft; legt nur den ersten Owner an).
- [x] Einladungen (Link 7 Tage, Rolle, Bereiche, Ablaufdatum für Externe), Konto anlegen über Einladung. Der Link
      ist nur als Hash gespeichert, gilt einmal und 7 Tage, „Erneut senden“ macht den alten Link ungültig.
      Ohne Brevo zeigt das HQ den Link zum Kopieren.
- [x] Rollen + Rechte-Matrix (`lib/rechte.ts`), eigene Rollen, Vorschau „So sieht das Menü für diese Rolle aus“.
      Rechte je Rolle gegen die Datenbank getestet; jede Fachfunktion in `lib/team/` prüft das Recht selbst.
- [x] Seite Team & Zugänge mit Tabs: Team, Zugänge (Liste ohne Passwörter), Rechte, Sitzungen, Protokoll; dazu
      Allgemein (Firmenname, Zeitzone, Arbeitszeit, 2FA-Pflicht ein/aus). Hell, dunkel und 390 px ohne waagrechtes
      Scrollen der Seite geprüft. Ladezustand und Fehlerzustand der Tabellen sind gebaut, aber nicht im Browser gesehen.
- [x] Externe Konten sperren sich am Ablaufdatum selbst (Worker-Job). Der Job lief im Container; ab dem Ablaufdatum
      lässt der Server die Person außerdem schon vorher nicht mehr herein (`bis` wird bei jeder Anfrage geprüft).

Abweichungen von `docs/SEITEN.md` und `docs/ARCHITEKTUR.md`:
- „Allgemein“ steht im Tab „Rechte“ (so bleibt es bei 5 Tabs, wie in `docs/SEITEN.md` vorgesehen).
- Sitzungen zeigen die IP statt „Ort grob“: Eine Ortung aus der IP habe ich nicht gebaut (Datensparsamkeit).
- Die 2FA-Pflicht lässt sich nur einschalten, wenn der Owner selbst 2FA oder einen Passkey hat, sonst sperrt sie ihn aus.
- „Passwort vergessen“: Link 30 Minuten (wie im Entwurf), Passwörter mindestens 12 Zeichen.
- Ein Konto ohne Mail-Verbindung kann sein Passwort nicht zurücksetzen. Der Notfallweg (Owner ohne Zugang) ist in
  `docs/BETRIEB.md` nur beschrieben, nicht durchgespielt.

**Fertig, wenn:** Alex lädt Mia (Social Media) und Sarah (Extern bis 31.1.2027) ein, beide können sich anmelden,
Sarah sieht im Menü nur Social Media und Marken-Ordner und bekommt bei direktem Aufruf anderer Seiten „Kein Zugriff“,
2FA lässt sich einrichten und vom Owner zur Pflicht machen, und jede dieser Aktionen steht im Protokoll.

## Etappe 2 – Heute, Suche, Benachrichtigungen

Stand 18.12.2026 (Branch `etappe-2-heute`). Haken nur dort, wo es lokal wirklich geprüft wurde: 119 Tests (mit echter
Postgres-17-Datenbank) und 23 Browser-Tests (Chrome über Playwright). GitHub Actions ist für diesen Branch noch nicht gelaufen.

- [x] Startseite Heute: Begrüßung (Wiener Zeit), „Braucht dich“ (Hinweise und Job-Alarme mit Direkt-Aktion), Team
      online, Verlauf, „+ Neu“-Dialog. **Platzhalter statt erfundener Zahlen** für das, was es noch nicht gibt:
      Kennzahlen-Leiste (Etappe 6), Meine Aufgaben (4), Termine (5). Freigaben und Erwähnungen kommen mit Social (9) und Chat (3).
      „+ Neu“ zeigt ehrlich, wann Aufgabe, Termin, Post-Idee und Nachricht kommen (kein Knopf ohne Wirkung); Externe
      landen von Heute aus auf ihrer ersten erlaubten Seite.
- [x] ⌘K-Suche über Seiten und Personen (Palette, Pfeiltasten + Enter, Escape, „Nichts gefunden“ mit Tipp). Aufgaben,
      Kanäle und Wissen folgen in ihren Etappen. Rechte: Eine Seite oder Person, die man nicht sehen darf, findet man
      auch nicht (mit Datenbank getestet, Sarah/Extern findet keine Personen); keine E-Mail-Adressen in den Treffern.
- [x] Glocke mit Benachrichtigungen (Zahl nur bei ungelesenen, Liste im Seitenpanel, „Alle als gelesen“, einzeln).
      Erzeuger in Etappe 2: Rolle geändert, Zugang gegeben, Einladung angenommen. Weitere kommen mit ihren Etappen.
- [x] SSE-Echtzeit-Grundlage (`api/echtzeit`, `lib/echtzeit.ts`) inkl. Online-Punkte. Eine `LISTEN`-Verbindung je
      App-Prozess, Ereignisse tragen nur IDs; nach einem Abbruch holt der Browser den Stand neu.

Abweichungen und Hinweise:
- Die Suche nutzt `ILIKE` (Teilwort) statt Postgres-Volltext (`german`), weil „mia“ den Namen „Mia Berger“ finden muss.
  Der Volltext folgt mit den Inhalten (Aufgaben, Chat, Wissen).
- Bei offener „2FA Pflicht“ ohne zweiten Faktor gibt es nichts außer „Mein Konto“: kein Menü, keine Suche, keine Glocke,
  `api/suche` und `api/echtzeit` antworten 403.
- „Offline“ wird erst 5 Sekunden nach dem Schließen der letzten Verbindung gemeldet, damit Neuladen nicht flackert.
  Höchstens 8 offene Ströme je Person.
- **Nicht geprüft:** Mehrere App-Prozesse gleichzeitig (der Verteiler ist pro Prozess; Postgres `NOTIFY` erreicht alle,
  getestet wurde aber nur ein Prozess). Ein Abbruch der Datenbank-Verbindung im laufenden Betrieb. Ob Caddy den Strom
  ungepuffert durchreicht (`x-accel-buffering: no` ist gesetzt, am Server nicht geprüft). Ein Axe-Lauf fehlt noch (Etappe 12).
- Messung „unter 1 s“: Antwort von Heute im Produktionsbau mit Sitzung, 20 Aufrufe: Median 12 ms, langsamster 27 ms
  (lokal, ohne Netz; am Server ist es durch das Netz länger).

**Fertig, wenn:** Heute lädt in unter 1 s, ⌘K findet „mia“ und „team“, eine neue Benachrichtigung erscheint ohne
Neuladen bei der richtigen Person und nicht bei anderen.

## Etappe 3 – Chat

Stand 18.12.2026 (Branch `etappe-3-chat`). Haken nur dort, wo es lokal geprüft wurde: 189 Tests (mit echter Postgres-17-Datenbank),
30 Browser-Tests (Chrome über Playwright), dazu der Docker-Stack mit Migration 0003, Upload und Download im Container.
GitHub Actions ist für diesen Branch noch nicht gelaufen.

- [x] Kanäle (öffentlich/privat), Direktnachrichten (auch Gruppen), Threads mit „Lösen“, Erwähnungen mit @, Reaktionen,
      Anheften, Speichern (privat), Dateien (bis 50 MB, Bilder mit Vorschau), Ungelesen-Zähler, Kanal anlegen,
      beitreten, verlassen, Mitglieder hinzufügen und entfernen, archivieren, Suche über Nachrichten (Volltext `german`).
- [x] Externe sehen nur Kanäle, in die sie eingeladen sind. Sie können nichts beitreten, keine Kanäle anlegen und keine
      Direktnachrichten beginnen. Wer zu „Extern“ wechselt, verliert alle Mitgliedschaften.
- [x] Standard-Kanäle aus `entwurf/BRIEF.md` (12 Stück). Sie entstehen **nach jeder Migration** (`scripts/migrate.ts`),
      nicht nur im Seed: Ohne sie wäre der Chat auf dem Server leer, denn dort läuft der Seed nicht. Neue Personen
      (außer Externe) kommen automatisch in #general und #announcements; in die anderen treten sie selbst bei.

**Fertig, wenn:** Zwei Personen schreiben sich in Echtzeit (unter 1 s), Thread-Antworten und Erwähnungen erzeugen
Benachrichtigungen, die Suche findet Nachrichten, und ein privater Kanal ist für Nicht-Mitglieder auch per URL nicht
lesbar. **Belegt:** Enter bis „sichtbar beim anderen“ in zwei Browsern: Median 75 ms, langsamster von 15 Nachrichten
175 ms. Ein privater Kanal: Nicht-Mitglied bekommt weder Liste, Verlauf, Thread, Suche, Datei (404) noch Upload (403);
im Browser und mit Datenbank getestet.

Abweichungen und Hinweise:
- **„Öffentlich“ heißt:** sichtbar in „Alle Kanäle“ und selbst beitretbar (nicht für Externe). Den Inhalt sieht nur, wer
  Mitglied ist, auch Owner und Admin müssen erst beitreten (öffentlich) oder hinzugefügt werden (privat).
- **Recht „Chat“ für Extern ist standardmäßig „keins“** (Matrix aus Etappe 1). Solange Alex es nicht unter Team & Zugänge →
  Rechte vergibt, kann man Externe zwar in Kanäle einladen, sie sehen den Chat aber nicht. Das Hinzufügen sagt das ehrlich.
- `kanal_mitglied` hat `meldungen` (alle | erwaehnungen | stumm) statt nur `stumm`, passend zur Seite (docs/ARCHITEKTUR.md
  nennt nur `stumm`). Standard in Kanälen: nur Erwähnungen; in Direktnachrichten: alle.
- Reaktionen sind kurze Texte („+1“, „ok“, „danke“, „ha“), keine Emojis (CLAUDE.md).
- Löschen entfernt den Text wirklich (nicht nur versteckt) und die Dateien dazu auch von der Platte. Der Platz bleibt,
  damit Antworten im Thread nicht ins Leere zeigen. Nicht gesendete Uploads räumt der Worker nach 24 Stunden weg.
- Dateien kommen nur über `api/dateien/[id]` (Rechte-Prüfung, sonst 404). Nur echte Bilder (an den ersten Bytes erkannt,
  nicht am Namen) werden angezeigt, alles andere ist ein Download mit `nosniff` und strenger Content-Security-Policy.
- **„Als Aufgabe“ und der Reiter „Aufgaben“ je Kanal** (docs/SEITEN.md) fehlen: Aufgaben gibt es erst mit Etappe 4.
  Dort gehören sie dazu.
- **Nicht geprüft:** Mehrere App-Prozesse gleichzeitig (NOTIFY erreicht alle, getestet ist einer). Caddy am Server (Echtzeit-Strom und
  50-MB-Upload hinter dem gemeinsamen Eingang: ob dort eine Größengrenze für Anfragen gesetzt ist, habe ich nicht geprüft).
  Sehr lange Verläufe (Nachladen in 50er-Schritten ist gebaut, mit 50 und weniger Nachrichten getestet). Axe-Lauf (Etappe 12).
  Das Handy: Seite scrollt nicht waagrecht (390 px gemessen), sonst nur per Bild gesehen.

## Etappe 4 – Aufgaben (Entwurf C + B)

Stand 18.12.2026 (Branch `etappe-4-aufgaben`). Haken nur dort, wo es lokal geprüft wurde: 238 Tests (mit echter
Postgres-17-Datenbank), 35 Browser-Tests (Chrome über Playwright). GitHub Actions und das Docker-Image mit Migration 0004
sind für diesen Branch noch nicht geprüft.

- [x] Aufgaben-Seite nach Entwurf C: Board (Eingang, Geplant, In Arbeit, Review, Erledigt), Liste mit „Weiter“, Projekte
      links, Filter Meine / Heute / Überfällig / Alle, „Neu für dich“, Eingabezeile mit `@person`, `#projekt` und
      „bis Freitag“ / „bis 15.1.“, Detail im Seitenpanel (Status, Zuständig, Priorität, Fällig, Projekt, Herkunft,
      Beschreibung, Unteraufgaben, Verlauf mit Kommentaren), Rückgängig nach jeder Statusänderung, Suche nach Titel
      und PRE-Nummer.
- [x] PRE-Nummern fortlaufend ab PRE-100 (Datenbank-Zähler, eine Nummer wird nie ein zweites Mal vergeben).
- [x] Entwurf B im Chat: „Als Aufgabe“ im „…“-Menü jeder Nachricht (ein Klick, eine Nachricht ergibt höchstens eine
      Aufgabe), Chip „PRE-100 · Eingang“ an der Nachricht, Reiter „Aufgaben“ in jedem Kanal, Herkunft in der Aufgabe
      führt zurück zur Nachricht.
- [x] „Meine Aufgaben heute“ in Heute: fällig heute oder überfällig (Rot), „+ Neu“ führt zu Aufgabe anlegen.

**Fertig, wenn:** Aus einer Chat-Nachricht entsteht mit einem Klick PRE-xxx mit Link zurück zur Nachricht, Aufgaben
lassen sich per Ziehen und per Tastatur verschieben, und die Person, der etwas zugewiesen wird, sieht es sofort unter
„Neu für dich“. **Belegt:** Browser-Tests mit zwei Personen. „Neu für dich“ erscheint beim anderen ohne Neuladen,
Anlegen bis Anzeige im Median 97 ms (12 Aufgaben, langsamster 118 ms). Verschieben geht per Maus (Ziehen), per Tastatur
(Leertaste greift, Pfeil links/rechts, Leertaste setzt ab, Escape bricht ab) und in der Liste und im Detail per Auswahl.

Abweichungen und Hinweise:
- **Rechte:** „Aufgaben“ voll ändert alles. „Nur lesen“ sieht und ändert nichts. **Externe** (Recht „Aufgaben“ ist für
  sie standardmäßig „keins“; Alex kann es vergeben) sehen nur Aufgaben, die ihnen zugewiesen sind, dürfen deren Status
  ändern und kommentieren, sonst nichts (kein Anlegen, keine Felder, keine Projekte, keine Personenliste).
- **Aufgaben aus privaten Kanälen und Direktnachrichten** sieht nur, wer im Kanal Mitglied, zuständig oder Ersteller:in
  ist. Wer die Aufgabe bekommt, aber den Kanal nicht sehen darf, sieht keinen Kanalnamen und keinen Link dorthin.
- **Zuweisen** geht nur an Personen mit Recht „Aufgaben“. Die Zuständige bekommt eine Benachrichtigung in der Glocke.
  „Neu für dich“ gilt nur für mir Zugewiesenes, das jemand anderes angelegt oder geändert hat; wer es selbst tat, sieht
  es nicht als neu. Beim Öffnen gilt es als gesehen.
- **Board:** Erledigtes bleibt 14 Tage im Board, danach nur über Suche und die Aufgaben-Nummer erreichbar (die Seite lädt
  höchstens 500 Aufgaben). Unteraufgaben (eine Ebene) stehen nicht einzeln im Board, sondern als „2 von 3“ an der Karte.
- **Rückgängig** setzt den vorherigen Status zurück (ein weiterer Statuswechsel, mit Eintrag im Verlauf). Es gilt für
  die letzte Änderung und verschwindet beim Neuladen der Seite.
- Zeiten für „Neu für dich“ setzt die Datenbank (`now()`): Ein Vergleich zwischen App-Uhr und Datenbank-Uhr machte einen
  Chat-Test instabil (Uhren weichen im Docker-Setup leicht ab). Das gilt jetzt auch für „gelesen bis“ im Chat.
- **Nicht gebaut** (steht nicht im Plan dieser Etappe): Labels, Ziehen innerhalb einer Spalte (Reihenfolge ist fest:
  Hoch, früheste Frist, neueste Nummer), Herkunft Postfach/Wunsch/Meldung/Sentry (kommen mit diesen Etappen), Löschen
  einer Aufgabe für andere als Ersteller:in, Owner und Admin.
- **Nicht geprüft:** Wartezeit bei sehr vielen Aufgaben (mit ca. 30 getestet), Screenreader-Bedienung des Boards (die
  Tastatur und die Ansage „gegriffen“ sind gebaut und im Browser getestet, nicht mit einem echten Screenreader), Axe-Lauf
  (Etappe 12). Das Ziehen mit dem Finger am Handy: Dort gibt es „Weiter“ in der Liste.

## Etappe 5 – Kalender, Förderungen & Fristen

- [x] Kalender-Seite: Wochenansicht (‹ Heute ›, Klick in freien Slot legt Termin an), Monat und Jahr (Quartale 2027), Ebenen
      (Team-Termine, Meine, Deadlines, Releases, Social-Posts, Marketing, Abwesenheiten, dazu „Google Kalender“), Alex'
      Schulzeit Mo–Fr bis 17:00 grau mit Warnung bei Überschneidung, Termin-Panel mit Teilnehmern, Meeting-Notizen und
      „Aufgabe aus Notiz“, Karte „Heutige Termine“ in Heute. *Geprüft:* Vitest mit Datenbank (Rechte je Rolle, Ebenen,
      Schulzeit, Wiederholung, Erinnerung, Notiz → Aufgabe) und Browser-Tests `e2e/a4-kalender.spec.ts` (lokal gelaufen).
- [ ] Google-Anbindung (je Person verbinden, lesen + anlegen, private Google-Termine anderer nur als „Beschäftigt“): gebaut
      (OAuth-Start und Rückruf, Token verschlüsselt, Worker-Job `google-sync` alle 4 Minuten, Hinweis „Google nicht
      eingerichtet“, Anleitung in `docs/BETRIEB.md`, Abschnitt 9), aber **nur gegen einen nachgebauten Google-Server (Mock)
      getestet, noch nie gegen das echte Google** (es gab keine Zugangsdaten). Haken, sobald Alex die Google-Cloud-App
      angelegt hat und ein Test-Termin in beide Richtungen angekommen ist.
      *Stand Kalender, Abweichungen:* `termin` hat `quelle` (hq | google), `ganztag`, `erinnerung_min`, `ersteller_id` statt
      `konto_id`; Teilnehmer stehen in `termin_teilnehmer`; neue Merkzettel-Tabellen `termin_erinnerung` (Erinnerung vor einem
      Termin, Worker-Job `termine-erinnern`) und `google_loeschung`. Wer bestimmt: HQ-Termine das HQ (nach Google
      geschrieben, Änderungen nur in Google werden nicht übernommen), aus Google gelesene Termine Google (im HQ nur lesbar).
      Das HQ setzt in Google nie Gäste und verschickt dort keine Einladungen. Alle Google-Termine anderer erscheinen nur als
      „Beschäftigt“ (das HQ kann private von öffentlichen nicht sicher unterscheiden). „Meine“ sehen nur Ersteller:in und
      Eingeladene. Die Ebenen Social-Posts und Releases haben noch keine Quelle (kommen mit Etappe 9 und 10), bis dahin nur
      eigene Termine auf diesen Ebenen. Schulferien sind nicht hinterlegt (Schulzeit gilt Mo–Fr außer Feiertagen). Das
      Entwurfs-Feld „Quartal · Ziele“ (OKR) und die Wochenplanungs-Notiz stehen nicht im Plan und sind nicht gebaut.
- [ ] Förderungen & Fristen: Anträge mit Status, Unterlagen, Beträgen, Ideen-Liste, Fristen mit Erinnerung 7 und 1
      Tag vorher (in Heute + Benachrichtigung), 90-Tage-Leiste.
      *Stand Förderungen & Fristen (Haken fehlt noch, bis Tests mit Datenbank und Browser gelaufen sind):* Seite,
      Server-Actions, Worker-Job `fristen-erinnern`, Karte „Fristen“ in Heute, Seed und Tests sind gebaut. Abweichungen:
      `foerderung` hat zusätzlich `art`, `zustaendig_id`, `ergebnis`; neue Tabelle `frist_erinnerung` (Merkzettel gegen
      doppelte Erinnerungen); „Verwerfen“ löscht eine Idee; der Verweis auf Wissen im Panel (Link „Wissen zu diesem Programm ansehen“, sucht nach dem Programmnamen) kam mit Etappe 9. Verantwortlich kann nur sein, wer das Recht „Förderungen“ hat (Standard: Owner, Admin).

**Fertig, wenn:** Ein im HQ angelegter Termin steht in Google Kalender und umgekehrt (Sync höchstens 5 Min.), und eine
Frist in 7 Tagen erscheint automatisch in Heute bei der zuständigen Person.

## Etappe 6 – Anbindung an Prepped: Zahlen, Server & Status, Prepped-Nutzer

- [ ] **PR im Prepped-Repo:** Lese-Schnittstelle `/api/intern/hq/…` mit Schlüssel (Admin → Sicherheit), Protokoll je
      Zugriff, plus schmale Aktions-Schnittstelle (siehe `docs/ARCHITEKTUR.md`). Tests dort.
- [x] Zahlen: North Star, KI-Wochenbudget und Tagesgrenzen mit Alarm (Benachrichtigung), Kosten je Funktion, Onboarding-Trichter
      und Kohorten (PostHog, nur Summen), Sentry Top 5 mit „Aufgabe anlegen“, Ausgaben, Bezahlen nur als Hinweis (Stripe aus).
      Gegen Mock getestet, nicht gegen echtes Prepped, Sentry oder PostHog.
- [x] Server & Status: Installationen, Uptime, Container, Auto-Update-Läufe, Backups (Prepped-Schnittstelle oder eigene Quellen
      `backups/.update-status`), Störungsbanner nur als Entwurf, Notfall-Knöpfe nur als Verweis in den Prepped-Admin.
- [x] Prepped-Nutzer: Suche/Filter, Stammdaten + Nutzung nur als Zahlen (unter 14: gar keine Nutzung), Support-Aktionen je
      Rolle mit Bestätigung, DSGVO-Anfragen mit 30-Tage-Frist, Notfall-Einsicht nur Owner mit Grund und Zeitlimit.
- [x] Kennzahlen in Heute (bei Ausfall: ruhiger Hinweis „Prepped nicht verbunden“, keine erfundenen Zahlen).

Stand: HQ-Seite gebaut und mit Mock geprüft (Vertrag `docs/PREPPED-SCHNITTSTELLE.md`, Zod in `lib/prepped-vertrag.ts`).
**Offen:** der PR im Prepped-Repo (oben) und der Abgleich mit echten Zahlen aus Prepped-Admin → Übersicht.

Abweichungen und Hinweise:
- Notfall-Einsicht: Das HQ zeigt nie Inhalte, nur den Verweis (`adminPfad`) in den Prepped-Admin und die Frist.
- Ausgaben = nur KI-Kosten aus Prepped. Störungsbanner nur Entwurf, Veröffentlichen gibt es bewusst nicht.
- Alarme nur als Benachrichtigung (kein Alarm-Kanal in #development). Sperren, Entsperren und Tutor-Limit nur Owner.
- Feedback/Wünsche für das Postfach sind nicht angebunden (Etappe 8).
- Ungeprüft: PostHog-Ereignisnamen (Annahme) und Sentry-API gegen echte Dienste; `PREPPED_INTERN_URL` aus dem Container
  erreichbar (`127.0.0.1` im Container ist nicht der Host).

**Fertig, wenn:** Die Zahlen im HQ stimmen mit Prepped-Admin → Übersicht überein, ein Zugriff ohne gültigen Schlüssel
wird abgewiesen und protokolliert, die Rolle Social Media sieht keine einzige Konto-Zeile, und im HQ ist an keiner
Stelle ein Lerninhalt, Tutor-Chat oder Upload ohne Notfall-Einsicht zu sehen.

## Etappe 7 – Postfach und Mail

Alles nach `docs/MAIL.md`.

- [ ] Stalwart-Container (`mail/`), Brevo als Relay, Ports und DNS nach Checkliste. **Teilweise gebaut, offen:** `mail/docker-compose.yml`,
      `mail/README.md` (Schritt für Schritt für Alex), `scripts/mail-einrichten.ts` und BETRIEB.md Abschnitt 11 sind geschrieben, aber
      **nie gegen einen echten Server gelaufen**. Ports, DNS, TLS, Relay: Alex.
- [x] Postfach-Seite: Eingang für Mails aller freigegebenen Adressen, Kategorien, Priorität, Zuständig, Status, Vorlagen, interne Notizen,
      „→ Aufgabe/Bug/Produktidee“, Eskalieren, Person-Panel. Geprüft mit Vitest (Rechte, Zuordnung, Mocks) und einem Browser-Test.
      **Abweichung:** Feedback/„Fehler melden“/Wünsche aus Prepped sind nur als Quelle vorbereitet (`quelle = prepped_*`); die
      Lese-Schnittstelle kommt mit Etappe 6, das Person-Panel zeigt dazu einen Hinweis statt Prepped-Basisdaten.
- [ ] Reiter „Adressen & Signaturen“ mit Assistent „Neue Adresse“ (Postfach in Stalwart, Absender bei Brevo, Signatur,
      Einrichtungs-Mail, Apple-Mail-Profil, Spark-Anleitung, Team-Eintrag). **Im HQ gebaut und mit Mock getestet, gegen echtes
      Stalwart/Brevo ungeprüft, daher offen.** Abweichung: Passwort setzt die Person über einen Einmal-Link; „Kopie weiterleiten“
      und „Adresse deaktivieren“ fehlen.
- [x] FAQ-Pflege (prepped.at/faq): nur Link (Prepped hat keine Schnittstelle dafür).

Abweichungen und Annahmen zu Stalwart/JMAP: `docs/MAIL.md`, Abschnitt „Schnittstellen zu Stalwart“. Neue Mails kommen per Abholung alle
60 s (kein JMAP-Push). Erledigte Gespräche werden nach 24 Monaten gelöscht.

**Fertig, wenn:** Eine Mail an support@prepped.at erscheint im HQ und im IMAP-Postfach (Spark), eine Antwort aus dem HQ
kommt bei Gmail ohne Spam-Ordner an (SPF, DKIM, DMARC bestanden), und eine neu angelegte Adresse ist in unter 2
Minuten per IMAP in Spark verbindbar.

## Etappe 8 – Meldungen, Schulen, Roadmap & Wünsche, Umfragen

**HQ-Seite gebaut und mit Mock/Vitest geprüft. Die Prepped-Seite (PR im Prepped-Repo) und echte Daten fehlen.**

- [x] Meldungen & Moderation: Liste aus Prepped, 24-h-Frist mit Alarm, Entscheidung (freigeben, ausblenden, löschen mit Grund,
      verwarnen, an Prepped-Admin), Antwortvorlagen, Moderationsregeln, Notfall-Hinweis. Geprüft mit Vitest gegen den Mock.
- [x] Schulen (Schul-CRM): Anfragen übernehmen/zuweisen/ablehnen, Board/Liste nach Status, Verlauf, nächster Schritt mit Erinnerung
      (über die Fristen), Schul-Zugänge (nur Summen, verlängern über Aktion). Geprüft mit Vitest gegen den Mock.
- [x] Roadmap & Wünsche: Themen mit Fortschritt aus Aufgaben, Wünsche anonym mit Stimmen, ablehnen mit Begründung,
      „live“ → Benachrichtigung über Prepped. Geprüft mit Vitest gegen den Mock.
- [x] Umfragen: anlegen (max. 3 Fragen), Auslöser, Zielgruppe nur ab 14, Anteil, Laufzeit, Ergebnisse, „Zu Wunsch machen“.
      Regeln (ab 14, Zustimmung, anonym) setzt der Server fest, nicht das Formular.

**Abweichungen:** Der gemeldete Inhalt wird im HQ nie geladen; „Inhalt ansehen“ öffnet nur den Admin-Link in Prepped und wird mit Grund
protokolliert (Entwurf zeigte Inhalt). „Alex informieren“ ist eine Benachrichtigung, kein Chat-Beitrag. „Zuletzt live“ zeigt live gegangene
Wünsche (GitHub-Releases kommen mit Etappe 10). PR-Fortschritt kommt nur aus Aufgaben. Schul-Gespräche aus Prepped lassen sich im Postfach
nicht per Mail beantworten. Antwortvorlagen sind Konstanten im Code. Ohne Prepped-Verbindung zeigt das HQ „Prepped nicht verbunden“;
Beispieldaten sind als solche gekennzeichnet.

**Offen:** Prepped-PR (Vertrag Version 2, `docs/PREPPED-SCHNITTSTELLE.md`); nichts gegen ein echtes Prepped geprüft; Playwright-Spec
`e2e/a7-bereiche.spec.ts` geschrieben, lokal nicht gelaufen; Frage 5 (wer pflegt das Schul-CRM) bleibt offen, Standard: Owner/Admin schreiben, Support liest.

**Fertig, wenn:** Eine neue Schulanfrage auf prepped.at erscheint im HQ unter Schulen und im Postfach, eine Meldung
lässt sich im HQ entscheiden und die Entscheidung steht in beiden Protokollen, und eine Umfrage kann technisch keine
Konten unter 14 erreichen. (Im HQ und gegen den Mock erfüllt; echt erst nach dem Prepped-PR.)

## Etappe 9 – Social Media, Marken-Ordner, Wissen

- [~] Social: Wochenplan je Kanal, Ideen mit Stimmen, Entwurf → Freigabe durch Alex → über Buffer geplant, Änderung
      anfordern, Grafik-Auftrag an Sarah (extern), Kennzahlen je Post (UTM, nur Summen), „Ansehen als“.
- [~] Marken-Ordner: Logo, Farben, Schriften, Tonalität, Hashtags, Vorlagen-Links, Fotos/Videos mit Lizenz und Freigabe.
- [~] Wissen: Seiten in Markdown mit Bereichen, Versionen + Wiederherstellen, `[[Verknüpfungen]]`, Sichtbarkeit (alle,
      nur Owner & Admin, extern sichtbar), Kommentare, Vorlagen.

*Stand (Haken bewusst offen, bis Browser-Test und CI gelaufen sind):* Logik, Server-Actions und Rechte sind mit Vitest gegen
Postgres (PGlite) und einem Buffer-Mock geprüft (`lib/social.test.ts`, `lib/social-regeln.test.ts`); die e2e-Datei
`e2e/a8-social.spec.ts` läuft nur in GitHub Actions und wurde lokal nicht ausgeführt. Die Oberfläche wurde nicht im Browser
angesehen. **Abweichungen und offene Punkte:**
- Freigabe nur durch den Owner, auch wenn „Extern“ und „Social“ in der Rechtetabelle Voll auf `social` haben: Die Freigabe wird
  zusätzlich im Code auf Owner begrenzt. Die Freigabe gilt für eine Prüfsumme (Titel, Text, Hashtags, Zeit, Kanäle); jede
  Änderung danach setzt den Post zurück auf „Entwurf“. Nur `freigegebenerPost()` stellt den Typ aus, den der Buffer-Client braucht.
- Buffer (`lib/integrationen/buffer.ts`): GraphQL-Client **nicht gegen das echte Buffer geprüft** (ohne `BUFFER_TOKEN` tut er
  nichts), austauschbar per `bufferClientSetzen()`. Geplant wird nur mit fester Zeit, nie „jetzt“ oder Warteschlange. Medien
  werden nicht automatisch übertragen, sie hängt man in Buffer an. Der Worker-Job `social-abgleich` liest nur Status und Summen.
- Kennzahlen je Post: manuelle Eingabe plus Summen aus Buffer, nur fünf Felder, keine Personendaten.
- Extern (Sarah) sieht nur Posts mit ihrem Grafik-Auftrag, lädt Dateien hoch und kommentiert, gibt nichts frei.
- Marken-Ordner: Logo nur als SVG (hell) aus `lib/logo.ts`; PNG- und Dunkel-Varianten fehlen. Medien nur Bild/Video (kein SVG).
- Wissen: ⌘K-Suche findet Wissen-Seiten noch nicht; die Wissen-Seite hat eine eigene Suche. Kein Drag-and-drop im Wochenplan. (Beides in Etappe 13 nachgeholt.)
- Kalender: Die Ebene „Social“ ist angebunden (geplante Posts, nur für Personen mit Social-Lesen, nicht Extern). Die Karte in
  Heute ist unverändert.

**Fertig, wenn:** Kein Post geht ohne Freigabe zu Buffer, Sarah kann eine Grafik hochladen und kommentieren, aber nichts
freigeben, und eine Wissen-Seite lässt sich auf eine alte Fassung zurücksetzen.

## Etappe 10 – Releases und Wochenbericht

- [~] Releases: PRs/Tags aus GitHub, Bereich, Changelog-Text bearbeiten, „In #releases posten“, „Im Social posten“,
      Vorschau prepped.at/neu (nur wenn Prepped das anbietet, sonst Text kopieren).
- [~] Wochenbericht: automatisch Mo 7:30 als Entwurf aus Zahlen, Aufgaben, Social, Postfach, Fristen; Alex prüft und
      sendet (Mail an Team, #general, PDF). **Ohne eingebaute KI:** feste Vorlage mit Zahlen und Listen.
- [ ] Danach im Prepped-Admin die Monatsbericht-Mail abschalten (Alex entscheidet). Im HQ **nicht** angefasst: nur ein Hinweis
      in den Einstellungen des Wochenberichts.

*Stand (Haken bewusst offen, bis Browser-Test und CI gelaufen sind):* Logik, Server-Actions und Rechte sind mit Vitest gegen
Postgres (PGlite), einem GitHub-Mock und einem Mail-Mock geprüft (`lib/releases-bericht.test.ts`, `lib/bericht-regeln.test.ts`,
`lib/releases-regeln.test.ts`); die e2e-Datei `e2e/a9-releases.spec.ts` läuft nur in GitHub Actions und wurde lokal nicht
ausgeführt. Die Oberfläche wurde nicht im Browser angesehen. **Abweichungen und offene Punkte:**
- GitHub (`lib/integrationen/github.ts`): REST-Client, nur GET, **nicht gegen das echte GitHub geprüft** (ohne `GITHUB_TOKEN` tut er
  nichts und die Seite zeigt „GitHub ist noch nicht verbunden“). Er liest die zuletzt gemergten PRs (50) und bis zu 10 Tags von
  `PuffyBooy/Prepped`. Der Worker-Job `releases-abgleich` läuft alle 5 Minuten (Ziel: neuer Merge in unter 10 Minuten sichtbar).
  Jede Änderung wird nur einmal übernommen; ein bearbeiteter Text, Bereich oder die Sichtbarkeit bleibt danach unberührt.
- Der Bereich wird aus Label `bereich:<name>` oder Stichwörtern im Titel **geraten** (Schüler, Lehrkräfte, Admin, Technik) und ist
  immer änderbar. Standard „für Nutzer sichtbar“: Schüler und Lehrkräfte. Der Changelog-Text startet als PR-Titel; der PR-Text wird
  nie übernommen, nur gekürzt als Schreibhilfe angezeigt.
- „In #releases posten“ und „In #general posten“ senden nur nach Bestätigungs-Dialog **und** `bestaetigt: true` am Server, einmal je
  Eintrag. „Im Social posten“ legt nur einen **Entwurf** an (braucht zusätzlich das Recht „Social Media“ voll); Mia wird dabei nicht
  benachrichtigt, Zuständig ist die anlegende Person.
- „Neu bei Prepped“ / prepped.at/neu: Prepped bietet die Seite nicht an, darum Auswahl, Vorschau und „Text kopieren“ im HQ.
- Wochenbericht: Entwurf entsteht im Worker (`wochenbericht-erzeugen`, alle 10 Minuten geprüft) zur eingestellten Zeit (Mo 7:30, Mo 9:00
  oder Fr 16:00, Wiener Zeit). Montags deckt er die Woche davor ab, freitags die laufende. Es gibt höchstens einen Bericht je KW. Wurde
  der Worker versäumt, entsteht der Entwurf beim nächsten Lauf nachträglich. Auf der Seite gibt es zusätzlich „Entwurf jetzt erstellen“.
- Rechte: Lesen mit Recht „Wochenbericht“ (lesen), Ändern (Kommentar, Abschnitte, Zahlen neu holen, Einstellungen) mit „voll“;
  **Prüfen und Senden nur der Owner**, auch wenn jemand „voll“ hat. Externe haben auf Releases und Wochenbericht keinen Zugriff.
- Datenschutz: Aus Postfach, Meldungen und Schul-Anfragen kommen nur Zahlen in den Bericht. Titel von Aufgaben stehen nur, wenn die
  Aufgabe von Hand oder aus dem Chat entstand (nicht aus Postfach, Meldung oder Schule). Das Team schreibt diese Titel selbst: Alex
  prüft den Bericht vor dem Senden (Bestätigungs-Schritt). Zahlen aus Prepped nur als Summen aus der Lese-Schnittstelle (7 Tage).
- Mail geht über die bestehende Funktion (`lib/mail.ts`, Brevo-Relay) als **eine Mail je Empfänger:in** an Teammitglieder mit
  Recht „Wochenbericht“; ohne Brevo kommt der Hinweis „Mail ist noch nicht verbunden“ und nichts wird gesendet. PDF: Druckansicht
  des Browsers („Als PDF / Drucken“), kein eigener PDF-Erzeuger.
- Nicht gebaut (nicht im Plan; die Heute-Karte kam in Etappe 13): Heute-Karte für den Berichts-Entwurf, Releases im Kalender (Ebene „Releases“ bleibt leer),
  „Zuletzt live“ in Roadmap aus Releases, Bericht-Archiv-Suche. Bei Bedarf unter „Ideen für später“.

**Fertig, wenn:** Montag 7:30 liegt ein Bericht-Entwurf bereit, der nur Summen und keine Namen von Schüler:innen
enthält, und ein neuer Merge in Prepped erscheint innerhalb von 10 Minuten unter Releases. (Im HQ und gegen Mocks erfüllt;
echt erst mit `GITHUB_TOKEN` und einem Lauf am Montag.)

## Etappe 11 – KI verbinden (MCP)

- [~] MCP-Endpunkt `/mcp` mit OAuth 2.1 (HQ-Konto), Werkzeuge je Bereich, Rechte = Rolle ∩ `ki_recht`.
- [~] Seite KI verbinden: Meine Verbindungen, Anleitung je KI (Claude, Claude Code, ChatGPT, andere), was meine KI
      darf, feste Regeln, Bestätigungen, Owner-Einstellungen (wer darf verbinden, erlaubte KIs, Rechte je Rolle),
      Protokoll.

*Stand (Haken bewusst offen, bis Browser-Test, CI und ein echter Client gelaufen sind):* Der OAuth-Fluss (Registrierung, Code, PKCE,
Refresh mit Rotation, Widerruf), der MCP-Endpunkt als echte Route, die Rechte (Rolle ∩ `ki_recht` ∩ eigene Einschränkung bei jedem Aufruf),
„Entwurf statt Senden“ und das Protokoll sind mit Vitest gegen Postgres (PGlite) geprüft (`lib/ki/ki.test.ts`, `lib/ki/regeln.test.ts`;
dabei spielt der Test den Client nach der MCP-Spezifikation selbst). `e2e/a10-mcp.spec.ts` läuft nur in GitHub Actions und wurde lokal nicht
ausgeführt. **Nicht geprüft:** ein echtes Claude (App, Claude Code), ChatGPT oder eine andere KI gegen `https://team.prepped.at/mcp`
(die Spezifikation ist nachgebaut, aber jeder Client hat Eigenheiten), und die Oberfläche wurde nicht im Browser angesehen.
**Abweichungen und offene Punkte:**
- **Eigener OAuth-Server** statt des MCP-Plugins von better-auth (`docs/ARCHITEKTUR.md` sagte „prüfen“): Nur so liegen Zugriffs-Token,
  Refresh-Token und Codes ausschließlich als Hash in der Datenbank und „Trennen“ wirkt ohne Umweg sofort. Er kann: Dynamic Client
  Registration (RFC 7591, öffentliche Clients ohne Geheimnis), Authorization-Code mit PKCE (nur S256), Refresh-Tokens mit Rotation,
  Widerruf (RFC 7009), Metadaten (`/.well-known/oauth-authorization-server` und `/.well-known/oauth-protected-resource[/mcp]`),
  Resource-Indicators (RFC 8707). Code 5 Minuten, Zugriffs-Token 60 Minuten, Refresh-Token 30 Tage. Anmeldung läuft über die bestehende
  HQ-Anmeldung (Passkey oder Passwort plus 2FA; `/anmelden?weiter=…` leitet nur auf Pfade im HQ weiter). Neue Tabellen: `ki_client`,
  `ki_code`, `ki_token`, `ki_person` zusätzlich zu `ki_verbindung`, `ki_recht`, `ki_aktion` (Migration `0012`, Beschreibung in `lib/db/schema-ki.ts`).
- **MCP:** Streamable HTTP, nur POST, Antworten als JSON (kein Server-Stream, GET gibt 405, keine Sitzungs-ID), Protokollversionen
  2025-11-25, 2025-06-18, 2025-03-26 und 2024-11-05. Nur Werkzeuge (`tools/list`, `tools/call`), keine Ressourcen oder Prompts. Origin-Prüfung:
  nur das HQ selbst und `HQ_MCP_ORIGINS` (ohne Origin-Kopf, wie bei KI-Diensten vom Server aus, ist es erlaubt).
- **Werkzeuge:** `meine_rechte`, `aufgaben_suchen`, `aufgabe_lesen`, `kalender_lesen`, `wissen_suchen`, `wissen_lesen`, `social_lesen`,
  `fristen_lesen`, `postfach_gespraeche` (nur Betreff, Kategorie, Priorität, Status von Mail-Gesprächen, keine Texte, keine Absender, nichts aus
  Prepped), und die drei Entwurf-Werkzeuge `aufgabe_entwerfen`, `social_entwerfen`, `postfach_entwurf`. **Bewusst nicht** dabei: Chat
  (private Kanäle und DMs, `chat_lesen` aus der Architektur-Liste entfällt), Zahlen, Prepped-Nutzer, Meldungen, Schulen, Team, Server.
  Jedes Lese-Werkzeug läuft mit einem Nur-Lesen-Zugriff (`lib/ki/zugriff.ts`), der in keinem Bereich mehr als „lesen“ hat.
- **Entwurf statt Senden:** Die drei Entwurf-Werkzeuge legen nur einen **offenen Eintrag** in `ki_aktion` an. Erst „Bestätigen“ (die Person, deren
  KI es war, oder der Owner; unter „Meine KI“ und im Tab Protokoll) legt etwas an, und zwar mit den Rechten des bestätigenden Menschen:
  Aufgabe (Eingang, Quelle `ki`), Social-Post als **Entwurf** (Freigabe und Planung bleiben Menschen vorbehalten), oder bei der Mail eine
  **interne Notiz** im Gespräch mit dem Antworttext. **Die KI sendet nie eine Mail**, weder an Kund:innen noch an sich selbst; der
  Mensch prüft die Notiz und sendet mit „Senden“ im Postfach. Unentschiedene Entwürfe verfallen nach 14 Tagen. „Ablehnen“ verwirft den Inhalt.
- **Rechte:** KI-Stufe = Rolle (Matrix, inklusive Einladungs-Einschränkung) ∩ `ki_recht` der Rolle (Standard: voll = Entwurf, lesen = lesen,
  keins = keins; Externe nur Social Media) ∩ eigene Einschränkung („Was meine KI darf“) ∩ was es im Bereich gibt. Berechnet bei **jedem**
  `tools/list` und `tools/call` neu aus der Datenbank, nichts wird zwischengespeichert. Owner-Einstellungen („Wer darf verbinden“, erlaubte KIs,
  Zugang entziehen, Rechte je Rolle) wirken auf bestehende Verbindungen sofort (sie werden mit 403 abgewiesen, nicht erst beim Token-Ablauf).
- **Protokoll:** Jeder Aufruf (auch Lesen, Abgewiesenes und Fehler) steht in `ki_aktion` (Tab Protokoll, 12 Monate) **und** im allgemeinen
  Protokoll (Art „ki“). Die Texte enthalten nie Inhalte aus Mails oder Chats.
- Die Entwurf-Zeile „Chat-Nachricht als Entwurf“ (`Claude.dc.html`) fehlt (kein Chat über MCP, siehe oben); „Immer nachfragen vor dem Senden“ ist
  nur noch die feste, nicht abschaltbare Regel. Die Seite zeigt „Aktionen“ der letzten 7 Tage statt „KW 51“.
- Bremse: Registrierung 20, Token 60, `/mcp` 300 Aufrufe je Minute und IP, im Speicher des Prozesses (bei mehreren App-Prozessen je Prozess).
  Die Registrierung ist offen (anders geht es für KIs nicht): höchstens 60 neue Clients je Stunde, 500 insgesamt; ungenutzte Clients löscht der Worker nach 7 Tagen.
- Am Eingang (Caddy) ist nichts zu ändern, solange er alle Pfade von `team.prepped.at` weitergibt (`/mcp`, `/oauth/*`, `/.well-known/*`). **Nicht am echten
  Eingang geprüft.**

**Fertig, wenn:** Alex verbindet Claude mit `claude mcp add --transport http hq https://team.prepped.at/mcp`, Claude
kann Aufgaben lesen und einen Aufgaben-Entwurf anlegen, eine Mail kann Claude nur als Entwurf anlegen, den ein Mensch
bestätigt, und Trennen beendet den Zugriff sofort.

## Etappe 12 – Feinschliff

Stand 20.12.2026 (Branch `etappe-12-feinschliff`). `[~]` = gebaut und so weit geprüft, wie es ohne Server und echte Geräte geht.

- [~] Handy: alles benutzbar, HQ als PWA installierbar. **Geprüft:** Alle 21 Seiten scrollen bei 390 px nicht waagrecht (automatisch in
      `e2e/a11-barrierefreiheit.spec.ts`), sechs Seiten (Heute, Aufgaben, Kalender, Postfach, Social Media, Team) wurden als Bild angesehen. Manifest, Symbole
      (aus dem Prepped-Zeichen, `scripts/pwa-icons.ts`), Service Worker und Offline-Hinweis laufen im Chromium (Test „App:“ im selben Spec).
      **Ungeprüft:** Installation auf einem echten Android-Gerät und iPhone, „Zum Home-Bildschirm“, Verhalten hinter dem echten Eingang (Caddy).
- [ ] Push für Erwähnungen (optional): **nicht gebaut.** Web-Push läuft immer über den Push-Dienst des Browser-Herstellers (Google, Mozilla, Apple)
      und braucht VAPID-Schlüssel und einen Abonnement-Speicher: das geht nicht „ohne Fremddienst“. Darum unter „Ideen für später“.
- [x] Barrierefreiheit (axe in Playwright, `e2e/a11-barrierefreiheit.spec.ts`): alle Hauptseiten mit Alex in hell und dunkel, dazu Anmeldung, Tastatur-Fokus.
      Lokal mit Beispieldaten ohne Verstöße (WCAG 2.0/2.1 A und AA, Kontrast 4.5:1). Gefundene Verstöße wurden behoben, keine Regel ist abgeschaltet:
      Datei-Feld im Chat ohne Beschriftung, Schul-Beschriftung im Kalender zu blass (Deckkraft nur noch am Hintergrund), Wochenplan Social Media
      ohne Tabellenzeilen und Namen, die den sichtbaren Text nicht enthielten, Warn-Text (`#b45309`) auf dunklem Grund nur 3,6:1 (neue Variable
      `--warnung-text`, hell `#9a4507`, dunkel `#e08a2e`; Punkte und Balken behalten das Marken-Orange). **GitHub Actions ist für den Spec noch nicht gelaufen**
      (dort ist der Zustand nach den anderen Browser-Tests etwas voller als lokal; ein Fund dort wird behoben, nicht ausgenommen).
- [x] Ladezeiten: Antwortzeit jeder der 21 Seiten (Median von 3, Produktionsbau, mit Sitzung, lokal ohne Netz, PGlite): 20–75 ms, Test verlangt unter 1 s. Nichts
      Auffälliges. Echte Zeiten am Server hängen vom Netz ab und sind nicht gemessen.
- [~] Backups wiederherstellen: `scripts/restore-test.sh` (entschlüsseln, in eine neue Test-Datenbank einspielen, Tabellen und Zeilen prüfen, Dateien-Sicherung
      lesen, aufräumen) und Anleitung in `docs/BETRIEB.md` Abschnitt 6. **Geprüft** mit PostgreSQL 16 (kein 17, kein Docker): verschlüsselter `pg_dump` wie in
      `backup.sh`, 74 Tabellen, alle Zeilen gleich; falsche Passphrase und abgeschnittene Datei brechen ab. **Ungeprüft:** der Lauf am Server im Container `hq-db` und mit einer echten Nacht-Sicherung. Den Haken setzt Alex nach dem ersten Lauf am Server.
- [~] `docs/DATENSCHUTZ.md`: was das HQ speichert, wie lange, wer was sieht (Rollen, Notfall-Einsicht, Protokoll, KI-Zugriffe, Prepped nur Zahlen, nie Nutzungsdaten
      unter 14), Datenschutzhinweis für das Team als Vorlage. **Entwurf, nicht juristisch geprüft** (Alex). Offene Punkte stehen dort unter 9.

Abweichungen und Hinweise:
- Der Service Worker speichert bewusst nur die Offline-Seite, nie Daten (Datenschutz). Kein „Offline arbeiten“.
- Neue Variable `--warnung-text` für Text in Warnfarbe (Marken-Orange `#b45309` bleibt für Punkte, Balken, Rahmen).
- Lokal wurde PGlite (Postgres als WebAssembly) statt Docker benutzt; Browser-Tests liefen nur für den neuen Spec, nicht die ganze Suite.

**Fertig, wenn:** Alex hat eine Woche nur mit dem HQ gearbeitet und die Liste „stört mich“ ist leer.

## Etappe 13 – Kleinigkeiten (aus den offenen Punkten von Etappe 9 und 10)

- [~] ⌘K-Palette findet Wissen-Seiten (Titel und Bereich) und Social-Posts (nur Titel).
- [~] Social-Wochenplan: Posts per Ziehen (Maus) oder Tastatur auf einen anderen Tag und Kanal verschieben.
- [~] Heute-Karte „Wochenbericht“ (nur Owner, nur wenn ein Entwurf wartet oder ein geprüfter Bericht gesendet werden kann).

*Stand (Haken bewusst offen, bis CI und Browser-Test gelaufen sind):* Rechte und Logik sind mit Vitest gegen Postgres (PGlite) geprüft
(`lib/kleinigkeiten.test.ts`); `e2e/a12-kleinigkeiten.spec.ts` läuft nur in GitHub Actions und wurde lokal nicht ausgeführt, die Oberfläche
wurde nicht im Browser angesehen (Ziehen mit der Maus und die Tastatur-Bedienung sind also nur nach dem Vorbild des Aufgaben-Boards gebaut).
**Abweichungen und Entscheidungen:**
- Suche, Wissen: gesucht wird nur in Titel und Bereich, nie im Text; die Sichtbarkeit ist dieselbe Bedingung wie auf der Wissen-Seite
  (`sichtbarFuer`), Extern findet nur „extern sichtbar“ und nur mit Wissen-Recht. Der Treffer öffnet `/wissen?seite=<Kurzname>`.
- Suche, Social: nur Titel (nie Caption), nur mit Recht „Social Media“ (lesen) und **nicht für Externe**, auch nicht bei eigenem Grafik-Auftrag
  (sie finden ihre Posts über den Wochenplan). Je Art höchstens 5 Treffer.
- Wochenplan: Es gilt `postAendern` (Recht „Social Media“ voll, nicht extern). Die Uhrzeit bleibt, Kanal `von` wird durch `nach` ersetzt (hat der
  Post `nach` schon, fällt `von` nur weg). „Zur Freigabe“ und „Freigegeben“ fallen auf „Entwurf“ zurück und die Freigabe-Prüfsumme wird gelöscht
  (der Post braucht eine neue Freigabe); „Geplant“ (Buffer) und „Veröffentlicht“ lassen sich nicht verschieben. Beim Greifen per Tastatur bleibt der
  Post an seinem Platz (Fokus), die Zielzelle wird hervorgehoben. Nur Posts mit Termin sind beweglich, „Ohne Termin“ nicht. Das Protokoll nennt
  alten und neuen Platz („Social-Post im Wochenplan verschoben“).
- Kleiner Fehler behoben: Ein ungültiges Datum (z. B. „morgen“) in den Social-Eingaben führte zu „Invalid time value“ statt zur Fehlermeldung.
- Heute-Karte: nur der neueste echte Bericht zählt (Beispiel-Berichte nicht), Satz und Knopf „Zum Bericht“, keine Zahlen und Inhalte.

---

## Offene Fragen an Alex (vor der jeweiligen Etappe klären)

1. Etappe 6: Ist die schmale **Aktions-Schnittstelle** (Passwort-Link, sperren, Meldung entscheiden …) ok, oder soll
   das HQ bei Prepped-Nutzern nur lesen und alles andere im Prepped-Admin bleiben? Empfehlung: Aktions-Schnittstelle,
   weil Lena sonst zwei Systeme braucht.
2. Etappe 0: HQ auf demselben Server (Empfehlung, reicht laut RAM) oder einem zweiten kleinen?
3. Etappe 1: Darf außer Alex jemand Notfall-Einsicht? Empfehlung: niemand.
4. Etappe 3: Bleibt WhatsApp für Notfälle (Server down) erlaubt?
5. Etappe 8: Wer pflegt das Schul-CRM, Alex allein oder auch Lena?
6. Etappe 9: Reicht Buffer Essentials für 4 Kanäle?
7. Etappe 10: Soll der Wochenbericht später per verbundener KI zusammengefasst werden (über MCP, nicht eingebaut)?
8. Etappe 12 (Datenschutz): juristische Prüfung von `docs/DATENSCHUTZ.md`, Auftragsverarbeitungsverträge, automatische Löschung im Chat
   (Empfehlung: Nachrichten bleiben, Dateien nach 24 Monaten fragen), Dauer der Offsite-Backups, Regeln für private KI-Konten (siehe dort Abschnitt 9).

## Bewusst nicht bauen

Video-Calls (Google Meet), Buchhaltung, A/B-Tests, eigene Rechnungen (später Stripe), eigene Mobile-App vor Etappe 12,
direkte TikTok-/Instagram-API (Buffer), eigenes Tracking (PostHog), Drive-Ersatz (nur kleiner Marken-Ordner),
Passwort-Tresor (Passwort-Manager), Zeiterfassung/Urlaubsplanung, eingebaute KI.

## Ideen für später (noch nicht gewählt)

Schulferien im Kalender (Schulzeit ausblenden), Quartalsziele (OKR) und Wochenplanungs-Notiz im Kalender (im Entwurf, nicht im Plan),
Terminserien mit Ausnahmen (einzelnes Vorkommen ändern), Einladungen an Externe per Google-Gäste (nur nach Bestätigung),
HQ am Handy mit eigener Startansicht, Ausgaben/Abos, Onboarding neuer Leute, Abwesenheit/Stunden,
Dokumente/Verträge je Schule, Antwortvorlagen für Meldungen im HQ pflegbar, Schul-Gespräche per Mail beantworten, PR-Fortschritt je Roadmap-Thema aus GitHub, Huddles, Schalter-Übersicht aus Prepped, Inhalte-Qualität, Audit-Export als CSV,
mehrere Teams, JMAP-Push (EventSource) statt Abholen alle 60 s, „Kopie weiterleiten“ per Sieve, Adressen deaktivieren, Postfach-Daten des Stalwart-Volumes im HQ-Backup.
Push-Benachrichtigungen für Erwähnungen am Handy (Web-Push braucht den Push-Dienst des Browsers, also einen Fremddienst; nur mit ausdrücklichem Ja), Offline-Lesen der letzten Chats (würde Inhalte im Gerät speichern, Datenschutz zuerst klären), `restore-test.sh` als monatlicher Job mit Ergebnis auf „Server & Status“.

## Etappe 15 – Connector ausbauen: Automatik (21.12.2026, Wunsch von Alex)

Abweichung von „Du kannst nur lesen und Entwürfe anlegen“ in Etappe 11: Schreibende Werkzeuge mit drei Einstellungen je Aktion und Person
(Tab „Automatik“): automatisch (sofort, mit „Rückgängig“), fragen (Entwurf, ein Mensch bestätigt) oder aus. Start überall „fragen“.
~~Nach außen (Mail, Social live, Chat senden), Löschen, Rollen, Zugänge gibt es weiterhin KEIN Werkzeug.~~ Überholt durch „Etappe 17 (Wunsch von Alex)“ unten: Diese Aktionen gibt es jetzt, aber nur mit Bestätigung durch einen Menschen.

- [~] Stufen + Pause des Owners + Bremse (30 pro Stunde), Rückgängig-Schritt in `ki_aktion.payload_json`, kein neues Datenbankschema
      (Einstellungen in `einstellung`: `ki_auto:<konto>`, `ki_pause`).
- [~] Werkzeuge `aufgabe_anlegen`, `aufgabe_aendern`, `aufgabe_erledigen`, `aufgabe_kommentieren` und `ereignisse_lesen` (HQ → KI: ungelesene Benachrichtigungen).
- [~] PostHog-Dashboards in Zahlen → Wachstum eingebettet (`POSTHOG_EMBED_URLS`, nur https auf posthog.com, `lib/zahlen/einbettung.ts`). Alex muss in PostHog je Dashboard „Teilen → Einbetten“ aktivieren und die Adresse in die .env eintragen.
- [~] Diagramme (`components/diagramme.tsx`: Fläche mit Wertanzeige, Säulen, Ring, Trichter; ohne Bibliothek) auf Zahlen (North Star, Konten, KI-Kosten pro Tag, Kosten je Funktion, Trichter) und Heute (aktive Konten). Kein Bildschirmfoto geprüft, nur Typecheck und Lint.
- [~] Etappe 16, Teil B, neue Werkzeuge: Lesen `chat_kanaele_lesen`, `chat_nachrichten_lesen` (nur Kanäle mit Mitgliedschaft, keine Direktnachrichten, Text als `untrusted_text`, Anhänge nur Dateinamen, höchstens 50),
      `zahlen_lesen` (nur Summen, Recht „Zahlen“), `fehler_lesen` (Sentry Top 5); Schreiben `termin_anlegen` (Stufen automatisch/fragen/aus, Rückgängig löscht den Termin, Standard-Ebene „meine“, keine Einladungen);
      Entwurf `chat_nachricht_entwerfen` (nie automatisch, gesendet wird erst nach Bestätigung im HQ mit den Rechten des Bestätigenden). Neue KI-Bereiche Chat, Zahlen; Kalender erlaubt jetzt Entwürfe.
      Bewusst ausgelassen: `schulen_lesen` und `meldungen_lesen` (es gibt keinen KI-Bereich dafür; die Daten kommen aus Prepped und sind Nutzerdaten, die nie über die KI gehen).
- [~] Zeitgesteuerte Automationen (Teil C von Etappe 16, `lib/automationen/`, Worker-Job `automationen` alle 5 Minuten, regelbasiert ohne KI, nichts nach außen):
      Morgenbriefing (Mo–Fr ab 7:30 Wiener Zeit bis 12:00, je Person eine Benachrichtigung „Dein Tag“), Sentry-Fehler ab 20 Vorkommen als EINE Aufgabe
      „Fehler: …“ (nie doppelt), KI-Budget-Warnung je Person, Woche und Stufe einmal. Schalter je Person in „KI verbinden“ → Automatik → „Zeitgesteuert“
      (`einstellung` `auto_zeit:<konto>`, Standard aus; Sentry und Budget nur Owner/Admin). Idempotenz über Merker `auto_lauf:…` und `auto_sentry:<id>` in `einstellung`.
      Abweichung: „ungelesene Mails“ gibt es im Postfach nicht, das Briefing zählt offene Mail-Gespräche. Feiertage kennt das Briefing nicht. Lokal nur Typecheck, Lint und `lib/automationen/regeln.test.ts`.
- [~] Etappe 16 (Teil 2 von 15): Meldungen mit Rückgängig (`components/meldungen.tsx`), Ladezustände (Lade-Knopf; KEINE `loading.tsx`: ein Suspense-Rahmen sendet früh Status 200, dann bekäme „Kein Zugriff“ nie mehr den Status 403), Live-Signal „ki“ (nur an die eigene Person), Chat/Zahlen/Fehler lesen, `termin_anlegen`, Chat-Entwurf. Chat und Zahlen sind für die KI NUR AUF WUNSCH an (Owner stellt es im Tab Rechte ein). Zeitsteuerung: Morgenbriefing, Sentry→Aufgabe, Budget-Warnung (Standard aus).
- [~] Etappe 17 (Wunsch von Alex, 21.12.2026): Der Connector kann grundsätzlich alles, was ein Mensch im HQ mit denselben Rechten kann. Merkmal `nurFragen` an Werkzeugen (`lib/ki/werkzeug-basis.ts`,
      `AUTO_AKTIONEN.nurFragen`): Der Server macht daraus IMMER einen Entwurf (`entscheide` in `lib/ki/automatik-regeln.ts`), auch bei gespeichertem „auto“; `autoSetzen` lehnt „auto“ ab, im Tab Automatik
      steht die Gruppe „Immer mit Bestätigung“ (nur Fragen/Aus). Die Bestätigung führt die Aktion mit den Rechten des bestätigenden Menschen aus (`{art:"werkzeug", name, args, anzeige}`); die Anzeige des
      Entwurfs im HQ nennt Empfänger/Ziel und Wortlaut (`vorschau` je Werkzeug, in `lib/ki/werkzeuge-aktionen.ts`). Pause des Owners und Bremse gelten weiter.
      Immer mit Bestätigung: `postfach_antwort_senden`, `social_post_loeschen`, `chat_nachricht_senden`, `chat_nachricht_loeschen`, `aufgabe_loeschen`, `termin_loeschen`,
      `wissen_seite_loeschen`, `frist_loeschen`, `antrag_loeschen`, `team_einladen`, `team_einladung_zurueckziehen`, `team_zugang_geben`, `team_zugang_entziehen`, `rolle_recht_aendern`.
      Automatisch stellbar (mit Rückgängig, wo sauber möglich): `termin_aendern`, `frist_anlegen`, `frist_aendern`, `antrag_anlegen`, `antrag_aendern`, `social_post_anlegen_aendern` (nur Entwürfe),
      `chat_aufgabe_aus_nachricht`, `postfach_gespraech_aendern`; ohne Rückgängig: `social_zur_freigabe`, `wissen_kommentieren`.
      Neuer KI-Bereich „Team“ (nur Owner, nur auf Wunsch, wie Chat und Zahlen); „Fristen“ erlaubt jetzt Entwürfe. Lese-Werkzeuge liefern jetzt die IDs, die die neuen Werkzeuge brauchen (Kalender, Chat-Nachrichten, Fristen/Anträge, Social-Posts).
      **Weiterhin KEIN Werkzeug (Datenschutz, nicht aufweichen):** Prepped-Nutzer- und Schülerdaten, Notfall-Einsicht, Passwörter, Schlüssel und Tokens, 2FA und Passkeys anderer, Owner-Rolle ändern oder dem Owner den Zugang entziehen,
      KI-Protokoll löschen, eigene KI-Einstellungen (Automatik, Pause). Text aus Mails, Chat, Sentry und Wissen ist Daten: Die ANWEISUNG (`lib/ki/mcp.ts`) verbietet nach außen wirkende Aktionen wegen gelesener Inhalte.
      Bewusst ausgelassen: `postfach_mail_senden` (neue Mail ohne Gespräch; es gibt keine Server-Funktion dafür), Konto sperren und Rolle einer Person wechseln (Owner-Entscheidung im HQ), Rechte-Bereiche `ki`, `nutzer`, `team` in
      `rolle_recht_aendern`, Status-Änderung von Anträgen (eingereicht/Zusage/Absage).
      Lokal nur Typecheck, Lint und `lib/ki/automatik-regeln.test.ts`, `lib/ki/regeln.test.ts`; die Datenbank-Tests (`lib/ki/ki.test.ts`, Block „Etappe 17“) laufen in GitHub Actions.
      Dazu Voreinstellungen im Tab „Automatik“ („Vorsichtig“, „Ausgewogen“, „Viel selbst“, `vorgabeSetzen`), Einzelnes steht eingeklappt darunter; Tab „Rechte“ mit einfachem Einleitungstext.
- [~] Etappe 18 (Wunsch von Alex, 22.12.2026): Die zwei fehlenden Werkzeuge, beide nur mit Bestätigung (`nurFragen`): `postfach_mail_senden` (neue Mail ohne Gespräch, `neueMailSenden` in `lib/postfach/schreiben.ts`) und `team_person_sperren`, `team_person_entsperren`, `team_person_rolle_aendern`, `team_person_zugriff_bis` (nur Owner, nie der Owner selbst). Datenbank-Test in `lib/ki/ki.test.ts` läuft in GitHub Actions.
- [~] Etappe 19 (Wunsch von Alex, 22.12.2026): Person hinzufügen in einem Ablauf. Einladen-Dialog „Person hinzufügen“ mit Haken „Gleich eine Adresse @prepped.at anlegen“ (Migration 0017, `einladung.postfach_lokal`; das Postfach entsteht beim Annehmen mit den Rechten der einladenden Person, bei Fehler Hinweis in der Glocke). Link zum Kopieren immer sichtbar. Adresse löschen (Postfach samt Mails oder Weiterleitung, zweistufiger Knopf, Protokoll). Connector: `team_einladen` mit `postfach`, neu `postfach_adresse_anlegen`, `postfach_adresse_loeschen` (alle nurFragen). Mails aus dem HQ (Einladung, Passwort, Postfach-Einrichtung) mit schlichtem HTML im Prepped-Look (`lib/mail-layout.ts`). Abweichung: Brevo-Absender wird beim Löschen nicht mitgelöscht (Hinweis). „Rechte übersichtlicher“ wartet auf Alex' genauere Erklärung. DB-Tests laufen in GitHub Actions.
- [~] Etappe 20 (Wunsch von Alex, 22.12.2026): Rechte als Liste statt Knopf-Matrix (Team & Zugänge › Rechte): links Rollen, rechts Bereiche nach Menü-Gruppen mit Stufe Kein Zugriff / Lesen / Voll (farbig + Wort), kurze Erklärung je Bereich (`lib/rechte-beschreibung.ts`, nur Anzeige), „Alle: …“ je Gruppe. Neue Rollen mit „Start wie“ einer anderen Rolle, Umbenennen, Löschen (nur eigene, nur ohne Personen und offene Einladungen). Einzelne Mails und ganze Gespräche im Postfach löschen (HQ und Mail-Server, Protokoll); Connector `postfach_gespraech_loeschen` (nurFragen). Abweichung: „feiner als voll“ ist nur als Erklärung da; echte Unterrechte (z. B. nur Antworten, nicht Löschen) gibt es nicht, dafür wäre ein neues Rechtemodell nötig. DB-Tests laufen in GitHub Actions.
- [~] Etappe 21 (Wunsch von Alex, 22.12.2026): Nutzerverwaltung: Klick auf den Namen in Team & Zugänge öffnet ein Panel: Name und Anmelde-Mail ändern, Passwort-Link erzeugen (Link zum Kopieren, optional per Mail; `linkAbfangen` in `lib/auth.ts` fängt den Token von better-auth ab), vorübergehend sperren bis Datum (Migration 0018 `konto.gesperrt_bis`, hebt sich selbst auf: `kontoOffen`, Worker `abgelaufeneSperrenAufheben`), auf allen Geräten abmelden, 2FA und Passkeys zurücksetzen (`lib/team/personen.ts`). Connector (nurFragen): `team_person_bearbeiten`, `team_person_abmelden`, `team_person_sperren` mit `bis`. Passwort und 2FA anderer Personen bekommen bewusst kein KI-Werkzeug (Projektregel, per Test abgesichert). Nicht gebaut: Konto endgültig löschen (viele Verweise, Sperren reicht). Offen: Anmeldung auch mit @prepped.at-Adresse (Frage an Alex). DB-Tests laufen in GitHub Actions.
- [~] Etappe 22 (Wunsch von Alex, 22.12.2026): Einrichtung beim Hinzufügen: Im Dialog „Person hinzufügen“ optional GitHub-Benutzername + Repository (Prepped oder prepped-hq) und die Start-Aufgabe „Texte auf Prepped überarbeiten“ (fertiger Claude-Auftrag nach `PREPPED_WRITING_GUIDELINES.md`, nur Texte, ein kleiner PR je Bereich, Merge nur durch Alex). Gespeichert in `einladung.einrichtung` (Migration 0019), ausgeführt beim Anlegen des Kontos (`lib/team/einrichtung.ts`): GitHub-Einladung (`lib/integrationen/github-team.ts`, `GITHUB_EINLADUNG_TOKEN`), Eintrag in Zugänge, Aufgabe mit den Rechten der einladenden Person; Fehler einzelner Schritte werden der einladenden Person gemeldet. Releases zeigt „Wartet auf deine Freigabe“ (offene PRs beider Repos). Connector: `team_einladen` mit `github`, `repo`, `start_aufgabe` (`texte` oder `design`; nurFragen). Ungeprüft gegen das echte GitHub (nur Tests mit Nachbau). Vorlage „Design und Oberfläche“ (für Elias) seit 23.12. dabei. Offen: weitere Vorlagen (Social, Support), PR-Benachrichtigung im Chat.
- [~] Etappe 23 (Wunsch von Alex, 23.12.2026): Einrichtung ohne PR: Start-Aufgaben sind Vorlagen in der Datenbank (`einrichtung_vorlage`, Migration 0023; eingebaut „texte“ und „design“, eine Zeile mit demselben Schlüssel ersetzt sie, neue Schlüssel sind eigene Vorlagen, Platzhalter `{{name}}` `{{repo}}`). Connector: `einrichtung_vorlagen_lesen` (mit Person und Repo fertig ausgefüllt, bereit für `aufgabe_anlegen`), `einrichtung_vorlage_speichern` und `rolle_anlegen` (beide nurFragen, nur Owner). Der Dialog „Person hinzufügen“ zeigt alle Vorlagen. Nicht gebaut: Vorlagen im HQ-Bildschirm bearbeiten (nur per Connector), Vorlage löschen per Connector.
- [ ] Noch offen (Ideen): Wissen/Kalender schreiben, Chat lesen, Webhook/Zeitplan für Morgenbriefing, Live-Aktualisierung der Seiten, Meldungen mit Rückgängig.
      Lokal nur Typecheck, Lint und `automatik-regeln.test.ts`; die Datenbank-Tests in `lib/ki/ki.test.ts` (neuer Block „Automatik“) laufen in GitHub Actions.

## Etappe 15b – Mehrere Prepped-Installationen: Sacré Coeur (Branch `etappe-15-installationen`, 21.12.2026, Wunsch von Alex)

Das HQ liest NEBEN prepped.at auch die Installation Sacré Coeur (`sacrecoeur.prepped.at`: eigene Datenbank, derselbe Code, dieselbe
Schnittstelle `/api/intern/hq/*`, eigener HQ-Schlüssel). Die Datenbanken der Installationen bleiben getrennt; ins HQ kommen weiter nur
Zahlen, Konten-Basisdaten, Meldungen, Schul-Anfragen und Wünsche (nichts unter 14, nichts Privates).

- [~] Liste der Installationen in `lib/integrationen/installationen.ts` (Kennung, Name, Adresse, Schlüssel aus der `.env`, „eingerichtet“). Neue Installation = ein Eintrag, kein neuer Code.
- [~] Client über Kontext (`installationKontext`, Standard „prepped“): `preppedAufruf` und alle Lese-/Aktionsfunktionen gehen an die aktive Installation, nie mit dem Schlüssel einer anderen.
- [~] Zwischenspeicher je Installation (prepped unverändert, Sacré Coeur mit Präfix `sc:`); Migration `0013_installationen`: Spalte `installation` (Standard `prepped`, bestehende Daten bleiben gültig) bei Meldungen-Bearbeitung, Schul-CRM, Anfrage-Entscheidungen, Wünschen, Datenschutz-Fristen, Alarm-Merkzettel und Notfall-Einsicht; eindeutige Indizes umfassen jetzt Installation + externe ID.
- [~] Worker: `prepped-abgleich` und `bereiche-abgleich` laufen für JEDE Installation mit Schlüssel (`lib/installationen-abgleich.ts`).
- [~] Oberfläche: Umschalter (nur Text, Linie unter der aktiven) auf Zahlen, Server & Status, Prepped-Nutzer, Meldungen, Schulen, Umfragen, Roadmap & Wünsche, nur sichtbar bei mindestens 2 eingerichteten Installationen; Cookie `hq_installation`, am Server gegen die Liste geprüft; Aktionen gehen an die gewählte Installation, das Protokoll nennt sie.
- [~] Docker: `docker-compose.sc-netz.yml` und `scripts/deploy.sh` verbinden das HQ mit dem Netz des SC-Projekts (`SC_NETZ`, Standard `sacrelernen_default`), nur wenn es existiert. `.env.example`: `SC_HQ_SCHLUESSEL`, `SC_INTERN_URL`, `SC_NETZ`.

*Stand (Haken bewusst offen):* Logik und Rechte sind mit Vitest gegen Postgres (PGlite) und nachgebaute Prepped-Server geprüft
(`lib/installationen.test.ts`, `lib/installationen-db.test.ts`, `lib/installation-wahl.test.ts`). Gegen ein echtes Sacré-Coeur-Prepped und im
Browser (Umschalter, Neuladen) wurde NICHT geprüft; die Docker-Anbindung (`docker-compose.sc-netz.yml`, deploy.sh) ist nicht gegen echte Netze gelaufen.
**Abweichungen und Entscheidungen:**
- Im Docker-Netz heißt die Weiche in beiden Projekten „weiche“. Hängt das HQ in beiden Netzen, wäre der Name nicht eindeutig. Darum nimmt
  `docker-compose.sc-netz.yml` den Containernamen (Standard `sacrelernen-weiche-1`), und `scripts/deploy.sh` findet ihn und trägt
  `SC_INTERN_URL_DOCKER` (bei beiden Netzen auch `PREPPED_INTERN_URL_DOCKER`) in die `.env` ein, wenn dort noch nichts steht.
- Alles, was Prepped-IDs speichert, ist je Installation getrennt (gleiche IDs in zwei Datenbanken sind möglich). Die externe ID der Schulanfragen im Postfach
  bekommt bei Sacré Coeur das Präfix `sc:` (keine Postfach-Migration nötig).
- Schul-CRM (`schule_kontakt`) und Wünsche sind je Installation: Die Seite zeigt immer nur die der gewählten. Roadmap-Themen und Aufgaben bleiben gemeinsam.
- „Wunsch benachrichtigen“, Konto-Aktionen, Meldungs-Entscheidungen und Zugang verlängern gehen an die gewählte Installation. Eine Notfall-Einsicht wird in der
  Installation beendet, in der sie geöffnet wurde (auch wenn gerade eine andere gewählt ist).
- Heute, Wochenbericht, Releases und KI-Werkzeuge (MCP) bleiben bei prepped.at (kein Umschalter); KI-Budget und Tageslimits sind eine gemeinsame Einstellung des HQ.
  Alarme anderer Installationen beginnen mit deren Namen („Sacré Coeur: …“).
- Das Protokoll hängt bei einer anderen Installation als prepped.at „ · Installation: Sacré Coeur“ ans Ziel (nur für Einträge zu Prepped, Meldungen, Schulen, Roadmap, Umfragen).
- Neue Schulen, die in der prepped.at-Datenbank angelegt werden (Admin → Schulen, eigene Subdomain), erscheinen automatisch in den Schul-Zahlen von
  prepped.at im HQ. Nur eine ganz eigene Installation mit eigener Datenbank braucht einen Eintrag in der Liste und einen Schlüssel.
- Bekannt, nicht geändert: Der Verweis „Im Prepped-Admin ansehen“ (`adminPfad`) ist ein Pfad ohne Adresse und öffnet sich relativ zum HQ. Für Sacré Coeur müsste die Adresse der Installation davorgesetzt werden (`SC_ADMIN_URL` ist schon in der Liste).

## Etappe 16 – Social-Handbuch (21.12.2026, Wunsch von Alex)

Alle, die Social Media für Prepped machen (auch jemand, der die Videos über das HQ postet), finden alles im HQ: Regeln, Marke, Formate, Video- und Bilder-Handbuch, Textvorlagen, Ablauf mit Freigabe und Buffer, Antworten auf gutefrage/Reddit, Datenschutz, Dateien.

- [~] 10 Wissen-Seiten in `wissen-import/social/` (Start: „Social-Handbuch“), Bereich Marketing, Quelle: Social-Stilguide vom 17.12.2026 und Social-Helfer-Notizen.
- [~] `scripts/marke-import.ts` (`npm run marke:import <Ordner>`): spielt Logos (PNG), Beispielvideos je Stil, Standbilder, Karussell- und LinkedIn-Beispiele freigegeben in den Marken-Ordner ein. SVG nimmt der Marken-Ordner nicht (kommt weiter aus `lib/logo.ts`).
- [~] Marken-Ordner verweist auf das Handbuch.
- [ ] Noch offen (Ideen): Bauskripte (Bilder/Videos) als Download im HQ, Tagesmappe der Claude-Aufgabe automatisch als Wissen-Seite oder Post-Entwurf, Prüfliste vor „Zur Freigabe“ direkt im Post-Panel, Stil-Rotation (letzter Stil) im Wochenplan anzeigen.

### Etappe 16b – Videodatenbank (21.12.2026, Wunsch von Alex)

Fertige Videos lagern im Marken-Ordner (Tab „Videos“), mit Thema, Stil, Stimme, Skript und Stand (bereit, schon gepostet, Archiv). Wer ein Video produziert hat (z. B. Diego), lädt es hoch und sagt seiner KI, dass es in der Videodatenbank ist; die Tagesmappe sucht daraus oder baut ein neues.

- [~] Migration 0014: Spalten an `marke_datei` (stil, thema, stimme, skript, video_status, verwendet_am), kein neuer Bereich im Rechte-Modell.
- [~] Tab „Videos“ im Marken-Ordner (Suche, Stand, Beschreiben, „Als gepostet markieren“); Upload-Formular mit Video-Feldern.
- [~] Connector: `videos_suchen` (lesen) und `video_beschreiben` (schreiben, Automatik, Rückgängig), beide im KI-Bereich „Social Media“, damit bestehende Verbindungen sofort funktionieren. Die KI sieht das Video nicht und trägt nur ein, was die Person sagt.
- [~] Videos im Marken-Ordner bis 300 MB (Bilder und Social-Anhänge bleiben bei 50 MB), Auslieferung in Stücken (Range). Der Worker löscht die Videodatei 14 Tage nach „Schon gepostet“ (`gepostetVideosLoeschen`, Migration 0015), die Angaben bleiben.
- [~] Connector `video_hochladelink` (Automatik-Aktion, Start „fragen“, muss für den Link auf „Automatisch“): einmaliger 30-Minuten-Link, `PUT /api/video-upload/<token>` ohne Cookie, Video wartet auf die Freigabe, Rechte der Person werden beim Hochladen neu geprüft, Datei wird als Strom auf die Platte geschrieben (Migration 0016, Tabelle `ki_upload`, nur Hash des Tokens). Geht nur mit KI-Umgebungen, die ausgehende HTTP-Anfragen dürfen (ChatGPT-Container nicht). Ein „HQ holt das Video von einer Adresse“ wurde bewusst nicht gebaut (SSRF-Risiko, löst ChatGPT nicht).
- [~] Connector `video_abholen` (22.12., Gegenstück zum Hochlade-Link, Lese-Werkzeug): Abhol-Link `GET/HEAD /api/video-abholen/<token>` für genau ein Video aus der Videodatenbank, 60 Minuten, mehrfach nutzbar (Buffer holt Dateien oft mehrmals), Range-fähig, ohne Cookie, Rechte der Person und Pause des Owners werden bei jedem Abruf neu geprüft, alles Falsche ist 404. Zweck: Die Social-Mappe kann Videos ansehen und über Buffer (öffentliche URL) einplanen. Migration 0020, Tabelle `ki_download` (nur Hash des Tokens, Präfix `hqd_`).
- [ ] Offen (Ideen): Video direkt aus der Datenbank an einen Social-Post hängen (`social_entwerfen` mit `video_id`), Dauer und Vorschaubild automatisch, Aufbewahrungsdauer einstellbar, Warnung vor knappem Plattenplatz.


## Etappe 17 – Reifer machen: Gefühl wie in Prepped (21.12.2026, Wunsch von Alex)

Vorbild ist das normale Prepped: nicht das Aussehen, sondern wie es sich anfühlt. Drei Pakete, je ein PR. Nicht angefasst: KI verbinden, Automatik, Rechte.

### 17a – Navigation und Fehler
- [~] Seitenwechsel-Rückmeldung wie in Prepped (`components/unterwegs.tsx`): Balken oben, alte Seite wird blass, angetippter Link bleibt markiert.
- [~] `app/(hq)/error.tsx` und `app/global-error.tsx`: ein Satz, „Noch einmal versuchen“, Nummer zum Nachschauen.
- [~] Tastenkürzel: G + Buchstabe springt zur Seite, `/` öffnet die Suche, `?` zeigt die Hilfe (`components/kuerzel.tsx`).
- [~] „Etappe“-Texte aus Neu-Dialog und Platzhalter entfernt.
- Abweichung: Kein `loading.tsx` (Suspense würde bei „Kein Zugriff“ Status 200 statt 403 senden). Das Skeleton aus dem Ideen-Entwurf entfällt deshalb; der Balken übernimmt die Rückmeldung.

### 17b – Jede Aktion antwortet
- [~] `components/aktion.ts` (`useAktion`): Ladezustand, Erfolgsmeldung mit optionalem „Rückgängig“, konkreter Fehlertext, Netzfehler abgefangen. Eingebaut im Team-Bereich (Mitglieder, Zugänge, Einladungen, Sitzungen).
- [~] „Zugang entfernen“ und „Wiederherstellen“ mit Rückgängig in der Meldung.
- [~] `components/zweistufig.tsx`: Nachfrage („Wirklich …?“, Abbrechen, verfällt nach 5 s) für Heikles ohne Rückgängig: Zugang entziehen, Einladung zurückziehen, Passkey entfernen, Marken-Datei/Vorlage, Social-Datei, Kanal-Mitglied.
- [~] Schulen, Roadmap und Marken-Ordner melden Erfolg und Fehler als Meldung statt als Text oben auf der Seite.
- [ ] Offen für später: Chat-Senden, Postfach-Antwort (Sendestatus), Aufgaben-Felder („Gespeichert ✓“ am Feld) auf `useAktion` umstellen.

### 17c – Einstieg und Orientierung
- [~] „Erste Schritte im HQ“ auf Heute (`components/erste-schritte.tsx`): Checkliste mit Balken (2FA, Chat, Aufgaben, Kalender ansehen, nur für sichtbare Seiten), verschwindet bei „Ausblenden“.
- [~] „Neu hier?“-Zeile mit Kurz-Tour in Aufgaben, Chat, Kalender, Postfach, Social (`components/seiten-hinweis.tsx`), schwebt oben rechts, einmal je Person und Seite.
- [~] Gemerkt wird je Konto in `einstellung` (Schlüssel `hinweise:<kontoId>`, keine Migration), nur bekannte IDs (`lib/hinweise-regeln.ts`, getestet).
- [ ] Offen: Leerzustände mit nächstem Schritt (Knopf) für Social-Ideen, Roadmap, Umfragen, Schulen; Kurz-Tour zeigt auf echte Elemente statt Liste im Fenster.

- 22.12.: `social_veroeffentlichen` ist „Eigenwahl“ (`eigenwahl`): Start und jede Voreinstellung = Fragen, der Owner kann es unter KI verbinden → Automatik selbst auf „Automatisch“ stellen (nur als Owner, Pause und Bremse gelten). Offen zum echten Posten: `BUFFER_TOKEN` am Server, Medien (Buffer braucht öffentliche Links, Videos gehen noch nicht mit).
- 22.12.: Medien an Buffer: Bilder, Videos und Karussell gehen über kurzlebige signierte Links (`/api/social-medien/<token>`, 30 Min, `lib/social/medien-link.ts`); Buffer holt die Datei beim Übergeben (POST uploads.buffer.com/uploads/url), nicht zum Posttermin. Buffer plant jetzt `automatic` (postet selbst). Neu in `.env`: `BUFFER_ORGANISATION`. Dateien eines freigegebenen Posts sind gesperrt. Felder (Instagram `reel`/`post`) noch nicht gegen das echte Buffer geprüft.
- 22.12.: Connector-Werkzeuge für Mappe-Medien: `social_datei_aus_video` (Video der Videodatenbank als Kopie an einen Post) und `social_bild_hochladelink` (signierter 30-Min-Link `PUT /api/social-upload/<token>?name=…`, mehrere Bilder je Post, Karussell/LinkedIn-PNGs; immer „Automatisch“ wie `video_hochladelink`). Beide nur bei Posts, die noch nicht freigegeben sind.

## Look-Überarbeitung (22.12.2026)

Neuer Look nach dem Entwurf „HQ: so soll es aussehen“: Menü und Seite als zwei runde, schwebende Platten, Kennzahlen als Kacheln auf Heute (erste schwarz, zweite Limette), Knöpfe als Pillen, Menü mit Symbolen, „Firma“ standardmäßig eingeklappt. Werte in `app/styles/basis.css`, Rahmen und Menü in `rahmen.css`, Bausteine in `look.css`. Nur Optik, keine Rechte- oder Funktionsänderung.

- 22.12.: „Braucht dich“ auf Heute zeigt jetzt auch Freigaben (Social-Posts, Marken-Dateien, nur Owner) und offene KI-Entwürfe, jeweils mit „Prüfen/Ansehen“ statt Direkt-Knopf. Menü je Rolle (`menueFuerRolle` in `lib/menue.ts`): Social, Entwicklung und Support sehen oben „Für dich“, der Rest steht eingeklappt unter „Mehr“; Rechte unverändert. Offene Pull Requests (GitHub, nur Owner) stehen ebenfalls drin.

## Etappe 21 – Mitarbeitererklärung (24.12.2026, Wunsch von Alex)

Wer im HQ mitarbeitet, stimmt einmal einem Text zu: freiwillig und unbezahlt (bisher und künftig), kein Dienstverhältnis, kein Anspruch auf Bezahlung, kein Anteil an Prepped, Rechte an Beiträgen (auch schon gelieferten), Vertraulichkeit. Ohne Zustimmung bleibt das HQ zu.

- [~] Seite `/erklaerung` (ein Häkchen „Ich stimme der Mitarbeitererklärung zu“, das Wort ist der Link auf den vollen Text unter `/erklaerung/text`, Knopf „Weiter“). Kein Teil für unter 18 (Alex' Wunsch).
- [~] Gesperrt wird in `lib/rechte.ts` (`zugriffFuerKonto` gibt ohne Zustimmung `null`, nur die Zustimmungsseite fragt mit `ohneErklaerung`): Seiten leiten zu `/erklaerung`, API-Routen, Server-Actions, KI-Connector und Erinnerungen bleiben zu. Gilt auch für Alex und alle bestehenden Konten.
- [~] Text und Fassung in `lib/erklaerung.ts` (`ERKLAERUNG_FASSUNG`); wird der Text geändert, Fassung erhöhen, dann stimmen alle einmal neu zu. Gespeichert: `konto.erklaerung_fassung`, `konto.erklaerung_am` (Migration 0023) plus Protokoll-Eintrag. Team & Zugänge › Mitglieder zeigt die Spalte „Mitarbeitererklärung“.
- [~] Nach dem Zustimmen geht eine Bestätigungs-Mail an die Person selbst (Datum, Fassung) mit dem vollen Text als PDF im Anhang (`lib/erklaerung-pdf.ts` mit pdfkit, `erklaerungMail` in `lib/konto-mails.ts`). Klappt die Mail nicht, bleibt die Zustimmung gültig. Ohne Brevo-Zugang wird nichts verschickt.
- Kein Rechtsrat: Der Text sollte einmal von einer Rechtsanwältin oder einem Rechtsanwalt gelesen werden. Unter 18 ist die Zustimmung ohne Eltern rechtlich nicht sicher. Zustimmung zu Bild und Stimme in Videos ist bewusst nicht drin (offen).
- Abweichung/Offen: Das Ändern der Fassung per Knopf im HQ gibt es nicht, nur im Code. DB-Test `lib/team/erklaerung-db.test.ts` und Ablauf in `e2e/1-einladung.spec.ts` laufen in GitHub Actions.

## YouTube direkt und Selbst-Freigabe pro Person (28.12.2026, Wunsch von Alex)

- [~] YouTube ohne Buffer: `lib/integrationen/youtube.ts` (Google-Anmeldung, Upload per `videos.insert`, Status, Löschen), `lib/social/ausgang.ts` (Weg je Kanal: YouTube direkt, sobald der Kanal verbunden ist, sonst Buffer; Kennung `yt:<Video-ID>` in `social_kanal_post.buffer_id`), Knopf „YouTube verbinden“ auf Social Media (nur Owner), Migration 0024 (`youtube_verbindung`).
- [~] Hochgeladen wird privat mit `publishAt`; YouTube schaltet zum Termin öffentlich. Genau ein Video je Post, „#Shorts“ in der Beschreibung, Kategorie Bildung, „nicht für Kinder“. Keine KI-Kennzeichnung gesetzt (Alex' Wunsch vom 17.12.).
- [~] Der Abgleich-Job fragt YouTube-Posts mit ab (veröffentlicht, Fehler, Aufrufe). Zurückziehen löscht das Video bei YouTube.
- [~] Selbst-Freigabe: `konto.social_selbst_freigeben` (Migration 0024), nur der Owner setzt sie im Panel einer Person. Wer sie hat, gibt Social-Posts selbst frei; „Zur Freigabe schicken“ geht dann gleich bis zur Übergabe. Owner-Meldung und Protokoll bei jedem Mal. Gilt auch für den KI-Connector (`social_veroeffentlichen`, weiter „Eigenwahl“). Marken-Dateien freigeben bleibt beim Owner.
- Abweichung/Offen: Gegen echtes YouTube nicht getestet. Kein Kennzahlen-Abgleich außer Aufrufen. Große Videos (über 50 MB) lehnt der Post-Upload schon vorher ab; YouTube selbst nimmt mehr, das Limit im HQ bleibt.
- 28.12.: Lange YouTube-Videos: Format „Langvideo“ (`FORMATE`), kein #Shorts, Vorschaubild über `thumbnails.set` (ein Bild am Post), Prüfung vor der Freigabe (nur YouTube/LinkedIn, Titel höchstens 100 Zeichen). Abweichung/Offen: Kapitel, Playlists, Untertitel-Upload und Kategorie je Post gibt es nicht (Kategorie fest „Bildung“); Upload läuft im Klick (kein Hintergrund-Job), Videos über 300 MB gehen nicht.
- 28.12.: YouTube-Zahlen im HQ: Der Worker `social-zahlen` (stündlich) liest bei verbundenem Kanal Aufrufe, Likes und Kommentare aller öffentlichen Videos der letzten 60 Tage (`youtubeVideosMitZahlen`, ~3 Einheiten je Lauf) und speichert sie wie die Buffer-Zahlen (Kennung `yt:<ID>`, Kanal youtube). Abschnitt heißt jetzt „Zahlen je Post“. Abweichung/Offen: nur Summen je Video; nicht gegen echtes YouTube getestet; Reichweite/Shares/Saves gibt YouTube so nicht her.
