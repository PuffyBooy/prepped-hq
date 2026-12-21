---
titel: Bauplan des HQ: Etappen im Überblick
bereich: produkt
---
# Bauplan des HQ: Etappen im Überblick

Zusammenfassung von `docs/PLAN.md` im HQ-Repo (nur der Überblick, Stand 21.12.2026). Gebaut wird Etappe für Etappe, immer nur die nächste offene. Jede Etappe hat einen Branch `etappe-<nr>-<kurzname>` und einen Pull Request; der Owner merged selbst.

## Regeln für jede Etappe

- Hell und dunkel, Handybreite ohne waagrechtes Scrollen, per Tastatur bedienbar.
- Rechte am Server geprüft und für jede Rolle getestet; jede Admin-Aktion im Protokoll.
- Leer-, Lade- und Fehlerzustand für jede Liste.
- Lint, Typecheck und Tests grün in GitHub Actions; keine Geheimnisse im Diff.
- Beispieldaten sind erfunden (kein echter Schülerbezug).
- Am Ende: Haken im Plan setzen, Abweichungen kurz notieren. Neue Ideen kommen unter „Ideen für später“ in den Plan, nicht einfach in den Code.

Zeichen im Plan: `[x]` fertig und lokal geprüft, `[~]` gebaut, aber nur so weit geprüft, wie es ohne Server und echte Geräte geht, `[ ]` offen.

## Etappen

| Nr. | Thema | Stand |
|---|---|---|
| 0 | Grundgerüst und Server | gebaut; einige Punkte nur am Server prüfbar |
| 1 | Login, Team und Zugänge | gebaut und lokal geprüft |
| 2 | Heute, Suche, Benachrichtigungen | gebaut und lokal geprüft |
| 3 | Chat | gebaut und lokal geprüft |
| 4 | Aufgaben | gebaut und lokal geprüft |
| 5 | Kalender, Förderungen und Fristen | Kalender gegen nachgebautes Google getestet, Rest offen |
| 6 | Anbindung an Prepped: Zahlen, Server und Status, Prepped-Nutzer | HQ-Seite fertig gegen Mock; **PR im Prepped-Repo offen** |
| 7 | Postfach und Mail (Stalwart) | gebaut gegen Mock, echter Mail-Server noch ungeprüft |
| 8 | Meldungen, Schulen, Roadmap und Wünsche, Umfragen | HQ-Seite gebaut; Prepped-Seite fehlt |
| 9 | Social Media, Marken-Ordner, Wissen | gebaut, nicht gegen echte Dienste geprüft |
| 10 | Releases und Wochenbericht | gebaut, GitHub noch nicht echt getestet |
| 11 | KI verbinden (MCP) | gebaut |
| 12 | Feinschliff (Handy-App, Datenschutz-Dokument, Wiederherstellungstest) | teils gebaut |
| 13 | Kleinigkeiten aus Etappe 9 und 10 (Suche findet Wissen und Social-Posts, Wochenplan verschieben) | gebaut |
| 15 | Connector ausbauen: Automatik (21.12.2026) | in Arbeit |

## Etappe 15 in Kürze

Schreibende KI-Werkzeuge mit drei Einstellungen je Aktion und Person (Tab „Automatik“): automatisch mit „Rückgängig“, fragen (Entwurf, ein Mensch bestätigt) oder aus. Start überall „fragen“. Pause durch den Owner, Bremse bei 30 Aktionen pro Stunde. Neue Werkzeuge: Aufgabe anlegen, ändern, erledigen, kommentieren und „Ereignisse lesen“ (ungelesene Benachrichtigungen der Person). Nach außen (Mail, Social live, Chat senden), Löschen, Rollen und Zugänge gibt es weiterhin kein Werkzeug. Offene Ideen: Wissen und Kalender schreiben, Chat lesen, Zeitplan für ein Morgenbriefing, bessere Zahlen und Diagramme, Live-Aktualisierung der Seiten.

## Offene Fragen an den Owner

- Etappe 6: schmale Aktions-Schnittstelle (Empfehlung) oder nur Lesen?
- Etappe 0: HQ auf demselben Server (Empfehlung) oder einem zweiten?
- Notfall-Einsicht nur für den Owner (Empfehlung).
- WhatsApp für Notfälle bei Serverausfall erlaubt?
- Wer pflegt das Schul-CRM?
- Reicht Buffer Essentials für 4 Kanäle?
- Soll der Wochenbericht später per verbundener KI zusammengefasst werden (über MCP, nicht eingebaut)?
- Datenschutz: juristische Prüfung, Auftragsverarbeitungsverträge, Löschregeln, Offsite-Backups, private KI-Konten (siehe Datenschutz-Seiten).

## Bewusst nicht bauen

Video-Calls, Buchhaltung, A/B-Tests, eigene Rechnungen (später Stripe), eigene Mobile-App vor Etappe 12, direkte TikTok- und Instagram-API (Buffer reicht), eigenes Tracking (PostHog), Drive-Ersatz, Passwort-Tresor, Zeiterfassung und Urlaubsplanung, eingebaute KI.

## Ideen für später (nicht gewählt)

Schulferien im Kalender, Quartalsziele, Terminserien mit Ausnahmen, Einladungen an Externe per Google-Gäste (nur nach Bestätigung), Onboarding neuer Leute, Dokumente und Verträge je Schule, PR-Fortschritt je Roadmap-Thema, Audit-Export als CSV, mehrere Teams, JMAP-Push, Weiterleitungs-Kopie per Sieve, Stalwart-Daten im HQ-Backup, Push-Benachrichtigungen (nur mit ausdrücklichem Ja wegen Fremddienst), Offline-Lesen von Chats (Datenschutz zuerst klären), Wiederherstellungstest als monatlicher Job.
