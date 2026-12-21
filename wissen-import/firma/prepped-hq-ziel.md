---
titel: Prepped HQ: Ziel und Entscheidungen
bereich: firma
---

# Prepped HQ: Ziel und Entscheidungen

Prepped HQ ist die interne Firmen-Plattform von Prepped. Sie läuft getrennt von der Lernplattform unter `team.prepped.at`. Gebaut und betrieben wird sie laut [[Prepped HQ: Bau und Betrieb]].

## Warum das HQ?

Seit dem 16.12.2026 arbeiten mehrere Personen im Team (u. a. Social Media). Der Wunsch war ein typisches "Firmen-Backend": Chat wie in Slack, viele Planungsfunktionen, verschiedene Rollen, Daten und Mail an einem Ort.

## Grundentscheidungen

- **Eigene App**, nicht Teil von Prepped: eigenes Login, eigene Datenbank, eigener Container. Die Empfehlung "Tools zukaufen" wurde verworfen, gewünscht ist eine einzige eigene Oberfläche.
- **Reihenfolge:** erst klickbarer Design-Entwurf, dann echte App nach Freigabe. Bau-Start war der 20.12.2026.
- **Eigenes privates Repo** `prepped-hq`. Die Admin-Teile von Prepped (Schulen, Klassen, Kurse, Fächer, Inhalte, Medien) bleiben im Prepped-Admin. Das HQ bekommt nur Zahlen, KI-Kosten, Technik, Eingang und eine eingeschränkte Nutzerliste.
- **Domain** bleibt `team.prepped.at`.
- **2FA freiwillig** (empfohlen); der Owner kann eine Pflicht einschalten.
- **Keine eingebaute KI** ("Frag HQ" wurde am 16.12. entfernt). Stattdessen die Seite "KI verbinden": Jede Person verbindet ihr eigenes Claude, ChatGPT oder eine andere MCP-fähige KI über den HQ-Connector (OAuth mit HQ-Konto). Es gelten nur die Rollenrechte, Senden nach außen nur nach menschlicher Bestätigung, alles im Protokoll, der Owner legt erlaubte KIs fest. Der Wochenbericht kommt ohne KI aus.
- **Look:** Prepped-Marke (Ink, Papier, Limette; Inter und Inter Tight), dichte Werkzeug-Optik, hell/dunkel. Das HQ soll sich wie eine ruhige Status- und Admin-Übersicht anfühlen, nicht wie eine App.

## Seiten im Entwurf

Heute, Chat, Aufgaben, Kalender, Social Media, Postfach, Wissen, Zahlen, Prepped-Nutzer, Team und Zugänge, Plan und Architektur. Nach Runde 2 (Menü in Gruppen Arbeiten, Bereiche, Firma, Besprechung): Schulen (CRM), Förderungen und Fristen, Releases (aus GitHub), Wochenbericht (montags automatisch), Marken-Ordner, Zugänge ohne Passwörter. Danach: Login, Roadmap und Wünsche, Meldungen und Moderation, Server und Status, Umfragen, KI-Budget mit Tagesgrenzen, Datenschutz-Fristen.

**Aufgaben:** Umgesetzt wurde "Entwurf C" (Board im Chat-Look mit "Neu für dich" und Eingabezeile) plus Reiter "Aufgaben" in jedem Chat-Kanal und "Als Aufgabe" an Nachrichten.

## Mail-Plan (16.12.2026)

- Eigener Mail-Server **Stalwart** (IMAP, JMAP, SMTP, Spamfilter) als Container auf dem Server (Oracle Cloud).
- Eingehend Port 25 (Firewall-Regeln beim Bau prüfen). Oracle sperrt ausgehend Port 25, daher Versand über ein austauschbares Relay (587). Standard ist **Brevo** (gratis, 300 Mails/Tag); die Domain prepped.at ist dort verifiziert.
- **Wichtigste Anforderung:** Postfächer müssen per IMAP in Mail-Apps (z. B. Spark) verbindbar sein. Das HQ-Postfach spricht JMAP mit Stalwart.
- Bestehende Postfächer beim bisherigen Anbieter bleiben vorerst; Umzug später (Adressen anlegen, imapsync, MX umstellen, SPF/DKIM/DMARC). Plan B: HQ liest den alten Anbieter per IMAP.
- Neu im Postfach: Reiter "Adressen und Signaturen" mit Assistent (Postfach, Brevo-Absender, Signatur aus dem HQ-Profil, Einrichtungs-Mail, Apple-Mail-Profil, Spark-Anleitung). Mail-Apps speichern Signaturen selbst, daher einmal kopieren; beim Senden aus dem HQ automatisch.

## Offene Ideen (nicht gewählt)

HQ am Handy, Ausgaben/Abos, Onboarding, Abwesenheit/Stunden, Dokumente/Verträge, Huddles, Schalter-Übersicht, Inhalte-Qualität.

## Stand

Plan im Repo (CLAUDE.md, docs/PLAN.md mit Etappen 0-12, ARCHITEKTUR.md, SEITEN.md, MAIL.md, entwurf/). Weiter siehe [[Prepped HQ: Bau und Betrieb]]. Verwandt: [[Feature-Inventur und Schalter-Bereinigung]] (Schalter-Übersicht als HQ-Idee).
