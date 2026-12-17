# Seiten – Prepped HQ

Jede Seite mit Zweck, Inhalt, Funktionen und Rechten. Aussehen und Beispieldaten: die genannte Datei in
`entwurf/seiten/`. Alle Seiten folgen den Regeln aus `entwurf/UEBERSICHT.md`: Kopfzeile mit Brotkrume „HQ / Seite“,
rechts Hell/Dunkel und höchstens **ein** Limetten-Knopf; darunter H1 + **ein Satz**, der sagt, was gerade wichtig ist.

## Menü (`Nav.dc.html`)

Linke Spalte, einklappbar, drei Gruppen (jede einklappbar). Oben Logo „Prepped HQ“, Suche „Suchen & springen ⌘K“,
Glocke mit Zahl; unten die angemeldete Person mit Rolle und Online-Status.

| Gruppe | Punkte |
|---|---|
| Arbeiten | Heute, Chat, Aufgaben, Kalender |
| Bereiche | Social Media, Marken-Ordner, Postfach, Meldungen, Schulen, Wissen |
| Firma | Zahlen, Server & Status, KI verbinden, Wochenbericht, Roadmap & Wünsche, Umfragen, Releases, Förderungen & Fristen, Prepped-Nutzer, Team & Zugänge |

Zahlen-Abzeichen nur, wenn man etwas tun muss (ungelesene Erwähnungen, offene Freigaben, offene Mails, offene
Meldungen). Punkte ohne Recht werden nicht angezeigt. „Plan & Architektur“ und der „Review-Modus“ aus dem Entwurf
kommen **nicht** in die App.

**⌘K-Palette:** sucht über Seiten, Aufgaben, Kanäle, Personen, Wissen, Postfach, Schulen; Pfeiltasten + Enter; „Nichts
gefunden“ mit Tipp. **Glocke:** Liste der Benachrichtigungen, „Alle als gelesen“.

## Anmelden (`Login.dc.html`)

- Anmelden mit E-Mail + Passwort oder „Mit Passkey anmelden“. Unten: „team.prepped.at · nur für das Prepped-Team ·
  getrennt von Prepped-Konten“.
- Schritt 2 (nur wenn 2FA an): Code aus Authenticator, „Diesem Gerät 30 Tage vertrauen“.
- Nach dem Login ohne 2FA: Hinweis „Richte 2FA ein (freiwillig)“ mit „Jetzt einrichten“ / „Später“.
- Passwort vergessen → Link per Mail.
- Einladung: „Alex lädt dich als <Rolle> ins Prepped HQ ein“, Name, Passwort oder Passkey, Häkchen
  „Datenschutzhinweise für das Team gelesen“, „Konto anlegen“.
- Die Demo-Knöpfe aus dem Entwurf („Minute überspringen“, „Abmelden und von vorn“) nicht übernehmen.

## Heute (`Main.dc.html`)

Satz z. B. „Guten Morgen, Alex. 3 Dinge brauchen dich.“ Haupt-Aktion „+ Neu“ (Aufgabe, Termin, Post-Idee, Nachricht).
- **Prepped gerade:** Kennzahlen mit Zeitraum 7/30/90 Tage: Neue Registrierungen, Aktiv heute, Lernseiten gebaut,
  KI-Kosten, Offene Mails, Fehler (Sentry), je mit kleinem Verlauf und Trend.
- **Braucht dich:** Freigaben (Social-Post), Erwähnungen, Postfach ohne Zuständigkeit, Alarme (Server, KI-Budget,
  gescheiterte Jobs), Fristen. Jede Zeile mit Direkt-Aktion („Freigeben“, „Ich übernehme“, „Erledigt“).
  Leer: „Alles erledigt. Nichts wartet auf dich.“
- **Meine Aufgaben heute:** fällige und überfällige Aufgaben (überfällig rot), abhaken, Link „Alle Aufgaben“.
- **Kalender:** heutige Termine.
- **Team:** wer online ist („3 von 4 online“).
- **Verlauf:** letzte Ereignisse (z. B. „Update v2026.12.16 auf prepped.at eingespielt“).

## Chat (`Chat.dc.html`, dazu `AufgabenB.dc.html`)

Haupt-Aktion „+ Kanal“. Ersetzt die WhatsApp-Gruppen.
- Links: Kanäle (ungelesen fett mit Zahl), Direktnachrichten, Externe markiert, „Alle Kanäle“ zum Beitreten.
- Mitte: Nachrichtenverlauf mit Tagestrennern, Reaktionen, Thread-Zähler, Dateien, Eingabezeile mit @-Erwähnung.
- Seitenpanel: Thread (antworten, „Lösen“), Angeheftet, Dateien, Mitglieder verwalten, Benachrichtigungen (alle,
  Erwähnungen, stumm).
- „…“ an einer Nachricht: Antworten im Thread, Speichern, Anheften, Kopieren, **Als Aufgabe**, Bearbeiten/Löschen
  (eigene).
- Suche über Kanäle und Nachrichten.
- **Reiter „Aufgaben“ je Kanal** (Entwurf B): Aufgaben dieses Kanals gruppiert nach Status (Aufgabe, Zuständig,
  Fällig, Status, Priorität, Kommentare), „+ Aufgabe hinzufügen“, Herkunft verlinkt zur Nachricht.
- Neuer Kanal: Name, Sichtbarkeit Öffentlich (alle ohne Externe) / Privat (nur Eingeladene).
- Standard-Kanäle: #general #announcements #product #development #bugs #design #social #marketing #support #ideas
  #releases #growth.

## Aufgaben (`Aufgaben.dc.html`, Entwurf C)

Haupt-Aktion „+ Aufgabe“ bzw. Eingabezeile „Neue Aufgabe anlegen“ (mit `@person`, `#projekt`, Datum).
- Links: Projekte (Prepped Mobile Experience, Onboarding Redesign, Matura 2027, KI-Tutor verbessern, Neues Pricing,
  Marketing Launch Jänner, Schulkooperationen, Prepped HQ) und Filter „Meine“, „Neu für dich“.
- Ansicht **Board** (Eingang, Geplant, In Arbeit, Review, Erledigt) im ruhigen Chat-Look oder **Liste**.
- „Neu für dich“ oben: Aufgaben, die dir zugewiesen oder geändert wurden, „Alle als gelesen“.
- Detail im Seitenpanel: Titel, Status, Zuständig, Priorität (nur „Hoch“ rot), Fällig, Projekt, Herkunft (Chat,
  Postfach, Wunsch, Meldung, Sentry), Unteraufgaben, Kommentare, Verlauf.
- Ziehen zwischen Spalten, Rückgängig nach jeder Änderung.
- Varianten A und C liegen in `entwurf/varianten/` (A verworfen, C ist eingearbeitet).

## Kalender (`Kalender.dc.html`)

Haupt-Aktion „+ Termin“.
- Wochenansicht mit ‹ Heute ›, Klick in freien Slot legt Termin an. Hinweis zur Google-Verbindung („verbunden, Sync vor
  4 Min“). Private Google-Termine anderer nur als „beschäftigt“.
- Alex' Schulzeit Mo–Fr bis 17:00 grau, Warnung bei Überschneidung.
- Ebenen ein/aus: Team-Termine, Meine, Deadlines, Releases, Social-Posts, Marketing, Abwesenheiten.
- Termin-Panel: Teilnehmer, Meeting-Notizen (bleiben gespeichert), „Aufgabe aus Notiz“, Löschen; Google-Termine „nur
  dort änderbar“.
- Neuer Termin: Titel, Datum, Start, Ende, Ebene, Wiederholung, Erinnerung, Notiz.
- Jahresplanung: Quartale 2027, Klick auf Monat öffnet die Monatsansicht.

## Social Media (`Social.dc.html`)

Satz z. B. „2 Posts warten auf Freigabe, nächster Post heute 18:00.“ Haupt-Aktion „+ Post“, daneben „+ Idee“.
- „Ansehen als“ (Owner, Social Media, Extern) als kleines Dropdown (nur für Owner, zum Prüfen).
- Wochenplan je Kanal (Instagram, TikTok, LinkedIn, YouTube Shorts).
- Status: Entwurf → Zur Freigabe → Freigegeben/geplant → Veröffentlicht; „Änderung anfordern“ mit Text an Mia.
- Ideen sortiert nach Stimmen (▲), „In Entwurf umwandeln“.
- Letzte veröffentlichte Posts: Reichweite, Saves, Shares, Klicks, Registrierungen (UTM, nur Summen); pro Kanal ein
  Balkendiagramm.
- Post-Panel: Titel, Kanäle, Format (Reel, Story, Karussell, Short), Datum/Uhrzeit, Caption, Hashtags, Zuständig,
  Grafik an Sarah (extern), Grafik hochladen, verknüpfte Aufgabe, Vorschau, Kommentare, Planung zurückziehen.
- Extern (Sarah): nur ihr zugewiesene Posts, Grafiken hochladen und kommentieren, nicht freigeben.
- Gepostet wird ausschließlich über Buffer und nur nach Freigabe.

## Marken-Ordner (`Marke.dc.html`)

Haupt-Aktion „+ Hochladen“.
- Logo (SVG, PNG; Regeln „nie nachbauen, Mindestgröße 24 px“), Farben mit Regel „Limette höchstens ein Zehntel der
  Fläche“, Schriften (Inter Tight 800/700, Inter 400/500/600 mit Größenregeln), Tonalität, „Nicht schreiben“-Liste,
  Hashtags (Standard-Set), Vorlagen als Links zu Canva/Figma („Vorlage öffnen“, „Als Post starten“).
- Fotos und Videos: Suche, Filter (Art, Kanal, Freigabe), Lizenz (eigen, frei CC, nur intern), Freigabe durch Alex,
  Hinweis „keine erkennbaren Schüler:innen ohne schriftliche Einwilligung“.
- Verweis auf den ganzen Markenleitfaden in Wissen.

## Postfach (`Postfach.dc.html`)

Details zur Technik: `docs/MAIL.md`. Satz z. B. „5 offen, 1 wartet seit 31 Std.“
- Tabs: **Eingang**, **Adressen & Signaturen**, **FAQ**, **Protokoll**.
- Eingang: alle Team-Postfächer, für die man Zugriff hat, plus Feedback, „Fehler melden“ und Wünsche aus prepped.at.
  Filter: Kategorie (Datenschutz, Konto, Schulzugang, Presse, Bug, Feature-Wunsch, Rechnung, Förderung, Feedback,
  Spam), Priorität, Adresse. Mehrfachauswahl: Zuweisen, Als erledigt.
- Gespräch: Verlauf, Antworten mit Vorlage (Passwort zurücksetzen, Schulzugang Infos, Datenschutz Eltern, Danke für
  Feedback), interne Notiz, Zuständig, Status (Offen, Wartet auf Antwort, Erledigt), „→ Bug / Aufgabe / Produktidee“,
  „Eskalieren an Alex“, Wartezeit.
- Person-Panel: Rolle, seit, Plan, zuletzt aktiv aus Prepped („In Prepped-Nutzer öffnen“), Hinweis „Lernseiten, Chats
  und Uploads dieser Person sind im HQ nicht sichtbar“. Mail-Adressen von Nutzer:innen in Listen gekürzt (`m•••@gmx.at`).
- Adressen & Signaturen: Zustand Stalwart, Tabelle Adresse, Art, Wer hat Zugriff, Signatur, Speicher, IMAP verbunden;
  Assistent „Neue Adresse“ (siehe MAIL.md).

## Meldungen (`Meldungen.dc.html`)

Haupt-Aktion „Nächste Meldung übernehmen“. Satz mit Zahl offener Meldungen und ältester Wartezeit.
- Liste aus Prepped: Art (Lernseite, Upload, Kommentar, Name, Tutor-Antwort), Grund, gemeldet von (Rolle), Schule,
  seit, Status, Zuständig; Filter „Nur von Vorprüfung gesperrt“.
- Panel: Meldung, Inhalt verborgen bis „Inhalt ansehen (wird protokolliert)“ mit Grund; Entscheidung Übernehmen,
  Freigeben, Ausblenden, Löschen (Grund Pflicht), Konto verwarnen, An Prepped-Admin übergeben; Antwort mit Vorlage
  (geht als Mitteilung in der App, ohne Angaben zum Meldenden).
- Moderationsregeln: Frist 24 Stunden, Notdienst, Notfall „Strafbare Inhalte“: sofort sperren, nichts weiterleiten
  oder herunterladen, Alex informieren.

## Schulen (`Schulen.dc.html`)

Haupt-Aktion „+ Schule“.
- **Anfragen aus Prepped** (Tabelle `schul_anfrage`, nur gelesen): Zuweisen, „Als Schule anlegen“, Ablehnen.
- Schulen als Board oder Liste nach Status: Neu, Angefragt, Erstgespräch, Testphase, Partnerschule, Pausiert.
  Spalten: Schule, Status, Ansprechperson, Letzte Aktivität, Nächster Schritt, Schüler:innen, Quelle. Filter Schulform
  (AHS, HTL, HAK, BORG), Bundesland.
- Panel: Kontakte, Verlauf (Notiz, Anruf protokollieren), nächster Schritt mit Fälligkeit und Erinnerung (auch in
  Heute), „Mail im Postfach öffnen“, „Aufgabe anlegen“, „In Prepped-Admin öffnen“.
- Tab **Schul-Zugänge**: Zugangscode, Klassen, Lizenz bis, Nutzer:innen aktiv (nur Summen), „Zugang verlängern“
  (+6 Monate, höchstens bis 31.8.2028).
- Schule anlegen: Name, Ort, Ansprechperson, Funktion, Quelle (Formular, Mail schulen@, Messe, Empfehlung); startet als
  „Angefragt“ mit Schritt „Erstkontakt beantworten“ bis übermorgen.

## Wissen (`Wissen.dc.html`)

Haupt-Aktion „+ Seite“.
- Links: Bereiche (Firma, Produkt, Technik, Marketing, Support, Team, Besprechungen, Berichte), Favoriten ★, Suche in
  Titel und Inhalt.
- Seite in Markdown (Überschriften, Checklisten, Listen, Hinweise, Tabellen, `[[Seitentitel]]`-Verknüpfungen).
- Verlauf mit Wiederherstellen, Sichtbarkeit (Alle im Team, Nur Owner & Admin, Extern sichtbar), Kommentare im Panel.
- Neue Seite aus Vorlage.

## Zahlen (`Zahlen.dc.html`)

Haupt-Aktion „Aktualisieren“. Tabs: **Überblick, Wachstum & Nutzung, KI-Kosten, Technik, Finanzen**.
- Überblick: **North Star** „Wöchentlich Lernende mit Übung aus eigenem Stoff“ mit Erklärung und Verlauf; Konten
  gesamt, DAU/WAU/MAU, Registrierungen, Retention W4, Lernseiten, Übungen, KI-Kosten je aktivem Nutzer,
  Upload → erste Übung. Zeitraum 7/30/90/365 Tage.
- Wachstum: Onboarding-Trichter (PostHog, nur mit Zustimmung, nie unter 14), Kohorten.
- KI-Kosten: Wochenbudget (rollierend 7 Tage) mit Warnschwelle, Kosten je Funktion (Aufrufe, Ø, Summe, Anteil, Trend,
  p50/p95, Fehlerrate), **KI-Budget mit Grenzen** (Tageslimit je Funktion, Alarm-Kanal, Automatik „bei Überschreitung
  drosseln“ nur als Vorschlag an Prepped), fehlgeschlagene Generierungen.
- Technik: Uptime, Sentry-Fehler Top 5 mit „Aufgabe anlegen“.
- Finanzen: Hinweis „Bezahlen ist aus (gratis bis 31.8.2027)“, Ausgaben pro Monat, Forecast-Simulation ab Sept 2027,
  Rechner „Lohnt sich Plus?“.
- Quellenzeile unten. Nur Summen, nie Personen.

## Server & Status (`Server.dc.html`)

Haupt-Aktion „Jetzt prüfen“. Satz: Gesamtzustand.
- Server-Zeile (Oracle Cloud Frankfurt, ARM …). Installationen (prepped.at, sacrecoeur.prepped.at, team.prepped.at)
  mit Uptime 30 Tage, Antwortzeit, letztem Update.
- Auslastung 24 Std (Warnung ab 80 % in #development), Docker-Container (Status, RAM, Neustarts).
- Auto-Update-Läufe (Zeit, Stand, Änderung, Prüfungen, Dauer, Ergebnis, Log), Ablauf erklärt.
- Backups (letztes, Größe, Offsite).
- Störungsmeldung: Banner vorbereiten (Art, Wo, Text, Vorschau), „Veröffentlichen…“ mit Bestätigung.
- Notfall: Text + Verweise auf Prepped-Admin (Auto-Update anhalten, Funktion abschalten, Backup wiederherstellen).
  Gefährliche Knöpfe bleiben im Prepped-Admin.

## KI verbinden (`Claude.dc.html`)

Haupt-Aktion „Connector-URL kopieren“. Keine eingebaute KI.
- Meine Verbindungen (KI, seit, zuletzt, Trennen). Leer: „Du hast noch keine KI mit HQ verbunden …“.
- Anleitung in drei Schritten je KI: Claude (Einstellungen › Connectors; Claude Code
  `claude mcp add --transport http hq https://team.prepped.at/mcp`), ChatGPT (Entwicklermodus, Connector erstellen),
  andere MCP-KI. Dann mit HQ-Konto anmelden.
- Was meine KI darf: je Bereich Lesen / Entwürfe anlegen / nichts; „Nach außen immer nachfragen“ fest.
- Zum Ausprobieren: Beispiel-Fragen zum Einfügen.
- Was deine KI nie sieht: Schülerinhalte, Passwörter, personenbezogene Prepped-Daten.
- Owner: Wer darf verbinden (alle internen / auch Externe / niemand), erlaubte KIs, Rechte je Rolle, Protokoll mit
  „Bestätigen“/„Ablehnen“ für offene Aktionen, Übersicht wer verbunden ist.

## Wochenbericht (`Bericht.dc.html`)

Aktionen: Per Mail an Team, In #general posten, Als PDF, Einstellungen.
- Liste der Berichte, aktueller Bericht mit „Kommentar von Alex“, Kurzfassung, Abschnitten (Zahlen, Aufgaben, Social,
  Postfach, Fristen, Releases), einzeln ein-/ausblendbar.
- Einstellungen: Versandzeit (Mo 7:30, Mo 9:00, Fr 16:00), Empfänger, Abschnitte.
- Fußzeile: „Automatisch erstellt von Prepped HQ. Keine Inhalte aus privaten Lernseiten, Tutor-Chats oder Uploads.“
- Erstellt aus einer festen Vorlage, ohne eingebaute KI.

## Roadmap & Wünsche (`Roadmap.dc.html`)

Haupt-Aktion „Wunsch erfassen“. Tabs **Roadmap**, **Nutzerwünsche**.
- Roadmap: Themen nach Zeitraum, Fortschritt aus verknüpften Aufgaben und PRs; „Zuletzt live“ (letzte 5 Releases).
- Wünsche: Suche, Filter Status (Neu, Geprüft, Geplant, Abgelehnt, Live) und Quelle (Feedback in Prepped, Mail, Schule,
  Umfrage); Panel: Zu Thema hinzufügen, Aufgabe anlegen, Ablehnen mit Begründung, Als live markieren,
  „Nutzer:innen benachrichtigen“ (Hinweis in Prepped bei den Konten, die gestimmt haben; keine Mail, keine Namen).
- Wünsche kommen anonym: nur Text, Rolle, Stimmen.

## Umfragen (`Umfragen.dc.html`)

Haupt-Aktion „Neue Umfrage“. Satz mit den drei Regeln: nur mit Zustimmung, nie unter 14, anonym (Löschung nach
12 Monaten).
- Liste: Umfrage, Auslöser, Zielgruppe, Antworten, Rücklauf, Zeitraum, Status; Pausieren, Beenden.
- Ergebnisse, Freitext nur für berechtigte Rollen, „Zu Wunsch machen“.
- Neue Umfrage: Name, bis 3 Fragen (Skala 1–5, Auswahl, Freitext), Auslöser (nach erster Lernseite, nach Tutor-Chat,
  nach 7 Tagen, beim Abmelden), Zielgruppe (Schüler:innen ab 14, Lehrkräfte, Alle ab 14), max. Anteil, Laufzeit,
  Vorschau wie in Prepped, Als Entwurf / Starten. Höchstens eine Umfrage pro Person in 14 Tagen.

## Releases (`Releases.dc.html`)

Haupt-Aktion „Jetzt bei GitHub prüfen“.
- Liste der Änderungen aus GitHub (PRs, Tags) mit Bereich (Schüler, Lehrkräfte, Admin, Technik), Filter „Nur für
  Nutzer sichtbare“, Markierungen „in #releases gepostet“, „Text bearbeitet“.
- Changelog-Text bearbeiten (erscheint in #releases und auf prepped.at/neu), „In #releases posten“ (Bestätigung),
  „Im Social posten“ (an Social-Planer schicken).
- Vorschau „Neu bei Prepped“ mit Auswahl der Einträge.

## Förderungen & Fristen (`Foerderungen.dc.html`)

Haupt-Aktion „+ Frist / Antrag“.
- Fristen-Leiste der nächsten 90 Tage, Erinnerung 7 Tage und 1 Tag vorher (Heute + Benachrichtigung).
- Anträge: Programm, Status (Idee, In Arbeit, Eingereicht, Zusage, Absage), Verantwortlich, Unterlagen (Checkliste),
  Betrag, nächste Frist; Panel mit Notizen, Ergebnis, Verweis in Wissen.
- Ideen & mögliche Programme: „In Arbeit nehmen“, „Verwerfen“.
- Hinweis: Programmnamen, Beträge und Fristen vor Einreichung prüfen.

## Prepped-Nutzer (`Nutzer.dc.html`)

Aktion „Im Prepped-Admin öffnen ↗“. Satz: „Lernseiten, Tutor-Chats und Uploads sind hier nie sichtbar“.
- Rolle Social Media: Seite gesperrt mit Hinweis und Link zu Zahlen.
- Tabs **Konten**, **Datenschutz-Anfragen**.
- Konten: Suche, Filter (Rolle, Alter unter 14 / 14+ / 18+, Status, Schulform), Sortierung, Seiten.
- Panel: Stammdaten, Nutzung (nur Zahlen), Private Inhalte (gesperrt; „Notfall-Einsicht anfragen“ nur Owner mit Grund,
  befristet, „Einsicht jetzt beenden“), Aktionen je Rolle (Support: nur Passwort-Link; Owner: sperren, Tutor-Limit,
  Export, Löschung mit Pflicht-2FA), Protokoll.
- Datenschutz-Anfragen: Frist 30 Tage ab Eingang, Identität nur über Konto-Mail (unter 14: Eltern-Mail).

## Team & Zugänge (`Team.dc.html`)

Haupt-Aktion „+ Einladen“. Tabs **Team, Zugänge, Rechte, Sitzungen, Protokoll** (Allgemein über „…“ oder als Bereich
unter Rechte, damit es 5 Tabs bleiben).
- Team: Person, Rolle (direkt änderbar, wirkt sofort), 2FA, zuletzt aktiv, Zugriff bis, Externe; offene Einladungen
  (Erneut senden, Zurückziehen); Hinweise „Befristungen, fehlende 2FA, alte Prüfungen“.
- Zugänge: Dienst, Person, Stufe, Besitzer:in, geprüft am; „+ Zugang geben“, Stufe anklicken = entziehen; Hinweis
  Passwort-Manager.
- Rechte: Matrix Bereich/Aktion × Rolle (Voll → Lesen → Kein Zugriff, Owner gesperrt), eigene Rolle anlegen,
  „Vorschau als Rolle“ zeigt das Menü.
- Sitzungen: Gerät, Ort grob, zuletzt, Beenden.
- Protokoll: Suche, Art, Wann, Wer, Was, Ziel.
- Allgemein: Firmenname, Zeitzone, Sprache, Arbeitszeit (keine Push außerhalb), 2FA-Pflicht.
