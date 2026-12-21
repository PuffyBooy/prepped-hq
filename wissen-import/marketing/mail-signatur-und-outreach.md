---
titel: E-Mail-Signatur, Mail-App und Outreach
bereich: marketing
---

# E-Mail-Signatur, Mail-App und Outreach

## Signatur (12.12.2026)

- `alex@prepped.at` ist die Adresse für Presse und Outreach, `hello@` bleibt der Support.
- Mail-App für Prepped: Spark (Mac und iPhone). Apple Mail und Outlook gehören zu anderen Zwecken, dort nichts für Prepped einbauen.
- Drei Varianten (A Visitenkarte, B Logo und Banner, C kompakt) in `signatur/`, gebaut mit Playwright und der Marke aus `lib/logo.ts`. Gewählt: A1 für neue Mails und C2 für Antworten bei `alex@`. `hello@` bekommt „Prepped-Team“-Varianten ohne Handynummer, mit Link `prepped.at/hilfe`. Slogan: „Be prepared.“. Rolle: Gründer von Prepped.
- Bilder liegen unter `public/bilder/signatur/` (PR #145) und sind unter `https://prepped.at/bilder/signatur/…` erreichbar.
- Bug 15.12.: In Spark und Outlook erschienen nur Platzhalter („?“), in Gmail und Apple Mail ging es. Ursache: `next.config.ts` setzte CORP `same-origin` für alles. Fix PR #164: CORP `cross-origin` für `/mail/` und `/bilder/`. Bestätigung stand aus.

## Spark-Erweiterung und Entwürfe

- Die Spark-Erweiterung ist ein lokaler MCP in der Claude-Desktop-App und braucht die Spark-CLI (Symlink) sowie einen Neustart der App.
- Eine weitere IMAP-Erweiterung hängt an einem fremden Konto, dort nichts für Prepped anlegen.
- Spark hängt die Signatur selbst an, im Text steht nur der Gruß.
- Keine Mails an die eigene Schule, den Elternverein oder die Schüler:innenvertretung.

## Outreach-Welle (12.12., 10 Mails gesendet)

Empfänger: Landesschulsprecher Wien, Bundesschülervertretung, AKS, Schülerunion, Bundeselternverband, OeAD (Lernapps), Trending Topics, futurezone, Brutkasten, Standard. Adressen stammen von den Kontakt- und Impressumsseiten.

Antworten bis 14.12.:

- **OeAD:** Ein Plus-Abo außerhalb des Marktplatzes ist erlaubt, im Marktplatz-Login aber keine Abos. Die Frage zur Privatperson geht ans Team Marktplatz (Ticket). K.-o.-Kriterium: Die KI muss auf **anbieter-kuratierten Lehrplaninhalten** beruhen, Schüler-Uploads reichen nicht. Geplant: Doc „Gütesiegel Lernapps: Ticket und Mathe-Grundstock“ mit Marktplatz-Modus (Tutor nur Grundstock, keine Websuche, kein Plus). Wartet auf Gegenleser.
- **Brutkasten:** Redaktion will ein geschriebenes Startup-Porträt und fragte nach Nutzerzahlen. Antwort: Pilot an der eigenen Schule mit über 40 Nutzer:innen, steigend, rund 8 externe, seit ca. 2 Wochen online (Schätzung vom 15.12.).
- **Standard:** nur Autoantwort.
- Presse-Nachfassen eventuell Ende Februar.

## Weitere Einträge

- Startup Landscape Austria und Dealroom: Eintrag „Prepped.at“ (12.12.).
- LinkedIn-Unternehmensseite (Paket 11.12., Ordner `linkedin/`), Teil des Social-Auftritts, siehe [[Social-Media-Helfer und Videoproduktion]].

Siehe auch [[Rechts-Check und Rechtstexte]].
