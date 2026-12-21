---
titel: Prepped: Überblick und Chronik
bereich: firma
---

# Prepped: Überblick und Chronik

## Produktziel

Prepped ist eine Lernplattform für Schüler:innen in Österreich (Schularbeit, Matura). Kern: Lernseiten aus eigenem Stoff bauen, Lernkarten, Übungen, Probetests und ein KI-Tutor. Der Slogan lautet „Be prepared.“. Eine Besonderheit ist der eigene Stoff: Schüler:innen laden Material hoch, Prepped baut daraus sofort Lernseiten. Viele Nutzer:innen sind minderjährig, deshalb gelten strenge Datenschutz-Regeln (siehe [[Rechts-Check und Rechtstexte]]).

Das Repo hieß früher SacreLernen und heißt seit 28.11.2026 nur noch Prepped (GitHub `PuffyBooy/Prepped`). Betreiber ist derzeit eine Privatperson (Gründer Alex).

## Installationen

- **prepped.at:** das neue Prepped auf dem Zweig main, öffentliche Startseite, Ratgeber, Demo.
- **sacrecoeur.prepped.at:** die Schul-Installation für das Sacré Coeur, eigene Datenbank, seit 9.12.2026 auf dem main-Code im Schul-Modus, nur Login und App. Siehe [[Sacré Coeur: Umzug auf den main-Code]].
- **team.prepped.at:** das interne HQ (eigenes Repo `prepped-hq`, eigene Datenbank, eigener Login), live seit 20.12.2026.
- Der Server aktualisiert die Installationen automatisch (alle 2 Minuten, mit Backup), nach einem Merge ist kein Deploy-Skript nötig. Der gemeinsame Eingang (Caddy) wird dagegen von Hand aktualisiert (siehe [[Feature-Schalter und Notfall-Aus]]).

## Arbeitsweise

Alex merged selbst, Claude arbeitet mit Subagents. Lange Läufe (volle Testsuite, Builds) laufen auf GitHub über Branch und PR-Checks. Seit 13.12. bündeln Sammel-PRs mehrere Einzel-PRs. Grundregel: Funktionen sind hinter Schaltern und werden schnell auf „fertig“ gestellt, außer Bezahlen.

## Chronik der wichtigsten Etappen und PRs

- **27.–29.11.2026:** SEO-Plan, PR #66 (SEO) gemergt am 29.11., KI-Tutor-Schaufenster (PR #69) und agentischer Tutor (PR #73, 30.11.). Mega-Plan „Prepped für alle Schulen“ (PR #65). Etappe 0 und 1 gemergt, Umzug auf neue Domain erledigt (30.11.). CI und Branch-Schutz (PR #86).
- **1.–2.12.:** Etappe 2 (Schulen und Schulverzeichnis), 3c (Admin-Zentrale), 4 (Schüler-Upload, Meldungen, Eltern unter 14), 5 (Teilen, Prüfungskalender, Challenges, Einladungen; PR #106), neues Konto/Profil (PR #105), Feature-Schalter-Stufe „fertig“ (PR #107). Etappe 6 (Marke und neue Startseite).
- **3.12.:** Tour neu (PR #118), Schulsuche und BEV-Adressen (PR #119), Rechtstexte (PR #120), Namenscheck (PR #121), SEO-Nachzug (PR #122), Tutor-Websuche (PR #123). Siehe [[Schulsuche und Schulform-Vorsortierung]].
- **4.12.:** Multi-Agent-Audit (14 Fachleute, 4,69 von 10), Wow-Momente (PR #126). Siehe [[Wow-Momente und Bewegung]].
- **6.–10.12.:** Leistung, Layout und Sentry (PR #124), Mitdenken-Funktionen (PR #131), Schul-Umzug (PR #130, #132), Seitenwechsel (PR #133), Alarm-Mails (PR #134), README (PR #136). Siehe [[Seitenwechsel und Ladebalken schneller]] und [[Reaktive App: Mitdenken-Funktionen]].
- **11.–12.12.:** Ratgeber-SEO (PR #138, IndexNow), Startseite Paket 1 (PR #142), Nutzungsmessung mit PostHog (PR #137), Social-Media-Helfer, E-Mail-Signatur (PR #145), Outreach-Mails, Dealroom-Eintrag. Siehe [[SEO und Google-Auffindbarkeit]], [[Startseite und Website ausbauen]], [[Social-Media-Helfer und Videoproduktion]], [[E-Mail-Signatur, Mail-App und Outreach]].
- **13.–14.12.:** Sammel-PR #149 (Bezahlen mit Stripe, Baukasten, Rechts-Fixes; alle Schalter auf „fertig“), Lernen tiefer (PR #154), Pflicht-2FA (PR #155), Erste-Seite-Tutorial (PR #156), Interaktiv-Ausbau (PR #159). Rechts-Check mit Ampel. Siehe [[Einführungs-Tour und Mitmach-Tutorial „Deine erste Seite“]].
- **15.–16.12.:** Zusammen lernen (PR #163), Handy/iPad-Fehler (PR #165), Schulform (PR #167), Startseite Paket (PR #169), Bessere Erklärungen (PR #171), Mega-PR #170, Startseiten-Video (PR #173), Google-Login-Fix (PR #177), Produkt-Audit (4,3 von 10, P0: KI-Einwilligung im Erste-Seite-Assistenten, PR #176). Siehe [[Zusammen lernen: Lernräume und Dranbleiben]].
- **20.–21.12.:** Feature-Inventur (PR #178, rund 100 Funktionen bewertet), Copy-/UX-Writing-Audit (6 von 10), weniger Text (PR #180), englisches Startvideo (PR #186). HQ live auf team.prepped.at, Etappen 0 bis 12 gemergt (Mega-PR #17 im HQ-Repo).

## Offene Linien (Stand 21.12.2026)

- Bezahlen ist gebaut, Schalter aus. Vor dem Start: Doppel-Abo, Minderjährige als Zahlende, Datenexport.
- Englisch/Mehrsprachigkeit, HTL/HAK-Informatik und Zusammen-lernen-Ausbau warten auf Startsignale.
- Preise (Plus 6,99 € pro Monat u. a.) und Texte sind am 21.12. entschieden (siehe [[Startseite und Website ausbauen]]).
- Rechts-Fachprüfung und Entscheidung zu unter 14 stehen aus.
- HQ: Schnittstelle zu Prepped, echte Zugänge zu Diensten, Restore-Test am Server.

## Weitere Seiten im Wissen

[[KI-Tutor: Schaufenster, Werkzeuge und Websuche]], [[Feature-Schalter und Notfall-Aus]].
