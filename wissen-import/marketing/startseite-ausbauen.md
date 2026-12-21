---
titel: Startseite und Website ausbauen
bereich: marketing
---

# Startseite und Website ausbauen

Ideen-Runde vom 11.12.2026. Ideenseite als Artifact, Dateien in `startseite-ausbau/`.

## Befunde (live)

- Die Startseite verlinkte `/demo` nicht, die Handy-Startseite war ca. 19 Bildschirme lang (12 866 px), das Produktbild kam erst nach dem ersten Bildschirm, der Ratgeber stand nur in der Fußzeile, es gab nur gezeichnete Mockups statt echter App-Bilder.

## Pakete

- **Paket 1 (gebaut, PR #142, dann Sammel-PR #143):** Demo-Knopf, ehrlicher Startsatz (hängt am Schalter `schueler_upload`), Ratgeber sichtbar (Menü, Block, Fächer-Band), Handy kürzer mit fester Knopfleiste. Handy-Regeln in `components/oeffentlich/css/start-handy.css`, Leiste `StartLeiste.tsx`, Test p129.
- **Paket 2:** echtes Video, Seite „Für Eltern“, „Wer steckt dahinter“, öffentliches „Was ist neu“.
- **Paket 3:** Gratis-Werkzeuge ohne Login (Notenrechner, Lernplan, Matura-Countdown), Fach-Seiten nach Schulstufe. Später: echte Stimmen mit Zustimmung.

## Auswahl vom 15.12. und Bau (PR #169, gemergt 16.12.)

Alex wählte Video, Ratgeber ordnen, Notenrechner, Für Eltern, Über uns, Firmen/Kooperationen, Kontakt, Fußzeile. Neue Seiten: `/notenrechner` (en `/grade-calculator`), `/fuer-eltern`, `/ueber-uns` (Angaben: seit 2026, Gründer allein, kein Foto), `/fuer-firmen`, Kontakt mit `?thema=`. Tests p201, p204, p205. Für die Demo schrieb Claude Demo-Stoff Mathe (`inhalte/mathematik/`, 3 Themen mit `"nurDemo": true`, nur Demo-Konten sehen ihn).

## Startseiten-Video

- Version 1 war zu langweilig, daraus wurde ein animiertes 28-Sekunden-Video aus echten App-Bildern (Zoom, 3D-Lernseite, drehende Karte, getippter Tutor-Chat, Konfetti).
- Alex wollte „eigener Stoff = größter USP“ stärker betont, plus Schluss „Jetzt starten auf prepped.at“ und Szene „+ Hochladen“ (v4).
- Live in PR #173 (16.12., Abschnitt `#video`, `StartVideo.tsx`, Test p222). Neues Video = Datei in `public/bilder/video/` ersetzen.
- Englische Fassung am 21.12. in PR #186 (`prepped-in-28-seconds.mp4`), stumm. Quelle in `startseite-ausbau/video-en/`.
- Tipp: Für Aufnahmen `next build` und `next start` nutzen, `next dev` lädt `/demo` in einer Schleife. Volle Handy-Screenshots mit `reducedMotion: 'reduce'`.

## Stand 15.12.

Startseite 10 Abschnitte, Ratgeber 22 deutsche und 7 englische Artikel, Matura-Countdown, Ratgeber im Menü. Vorschläge: Cockpit und Funktionen zusammenlegen, Preise-Block kürzen, Lernräume erst zeigen, wenn der Schalter für alle an ist.

## Wichtig

Die Notiz „Schüler-Upload geht an die Lehrkraft“ ist überholt: Der Upload baut sofort (Schalter `selbst_bauen` und `schueler_upload` auf fertig).

## Texte und Preise (Entscheidungen 21.12.)

Preise: Plus 6,99 € pro Monat, Schuljahr 49 €, Schularbeits-Pass 3,99 € für 7 Tage, Duo 9,99 €, Team 14,99 €. Gratis-Gruppen-Pass endet mit der Startphase, Duo = zwei beliebige Personen, Presse-Seite nur Vorname und Rolle, „Keine Werbung“-Aussagen überall entfernen, Schule steht nicht auf der Preise-Seite. Schuleinstellungen: zuerst Mitglieder und KI an/aus, dann Logo und Farbe.

Siehe auch [[SEO und Google-Auffindbarkeit]].
