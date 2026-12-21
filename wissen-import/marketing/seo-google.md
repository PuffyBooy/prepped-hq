---
titel: SEO und Google-Auffindbarkeit
bereich: marketing
---

# SEO und Google-Auffindbarkeit

Ziel: Prepped soll bei Google gefunden werden. Plan als Artifact vom 27.11.2026, Umsetzung in mehreren Stufen.

## Stufe 1: PR #66 (gemergt 29.11.)

- `lib/suchmaschinen.ts`: Sperre für `sacrecoeur.` und `test.` (ENV `SUCHMASCHINEN=aus`, `GOOGLE_SITE_VERIFICATION`).
- `robots`, Sitemap, Open Graph, JSON-LD (`app/StrukturDaten.tsx`), README neu.
- Themeninhalte bleiben privat. Indexiert werden nur Marketing, Hilfe und Recht.

## Stufe 2: Logo und Beschreibung (PR #122, 3.12.)

- `public/favicon-96.png` als Google-Favicon (im `proxy.ts`-Matcher), alle Favicons explizit in `metadata.icons`.
- Gemeinsame Beschreibung in `lib/suchmaschinen.ts` („Lernplattform für Schulen in Österreich …“). Startseiten-Titel: „Prepped – Lernplattform für Schulen in Österreich: Schularbeit & Matura“.
- Test p65: Titel mit „Schularbeit“ und „Matura“, Beschreibung höchstens 160 Zeichen mit „Lernseite“ und „KI-Tutor“.
- Neue öffentliche Bilddateien müssen in den `proxy.ts`-Matcher, sonst leitet der Login-Proxy Google um.

## Stufe 3: Ratgeber und Fach-Seiten (11.12.)

- Live-Check: prepped.at wurde bei Google praktisch nicht gefunden, Technik war in Ordnung. Alex wählte „Ratgeber + Fach-Seiten“ (keine Seite pro Schule).
- `/ratgeber` und `/ratgeber/[slug]`, Inhalte in `lib/ratgeber/artikel/*.ts`: zunächst 14 Artikel (8 Lern-Tipps, 6 Fächer), JSON-LD, Test p138.
- Mehr Prepped-Bezug: Kästen „So geht’s in Prepped“ (Feld `inPrepped`, Bilder `public/bilder/ratgeber/*.webp`), `/llms.txt`, `PROFILE` (sameAs, LinkedIn), Titel mit „· Prepped“. PR #138 gemergt 11.12.
- IndexNow (PR #141): `lib/indexnow.ts`, `/indexnow.txt`, Meldung pro Release, Test p139.
- 8 weitere Artikel (gesamt 22), `/ratgeber/matura-countdown` (Termine aus BGBl. II 19/2025), „Ratgeber“ in der Hauptnavigation, Test p140. Zugrunde liegende Rechtslage: BGBl. I 105/2026 (SchUG), BGBl. II 283/2026 (30 %). Inhalt wanderte in den Sammel-PR #143. Später kamen englische Artikel hinzu (`/en/guides/slug`).
- Recherche zu Links und 20 Themen: `sichtbarkeit/recherche-links-und-themen.md`. Vorschlag Top 8: Matura-2027-Änderungen, Kompensationsprüfung, Mündliche, Deutsch-Textsorten, Englisch Writing, Notenschlüssel, Nachprüfung, Nachhilfe-Kosten. Fakten zur Matura-Reform vor dem Schreiben amtlich prüfen.

## Befund 16.12.

Google zeigte als Treffer `/demo` mit altem Titel „Prepped ausprobieren“. Live geprüft: Startseite technisch einwandfrei (200 auch für Googlebot, index, canonical, Sitemap Priorität 1, www/http leiten um). Ursache ist ein alter Google-Stand. Kein Code-Fix, in der Search Console die Startseite neu indexieren lassen.

## Offen

- Search Console und Bing einrichten, in 1 bis 2 Wochen Leistungsdaten auswerten.
- Mathe-Neuerungen 2026/27 sind in den Ratgeber-Texten noch nicht beschrieben.
- GitHub About und Topics lassen sich per API nicht aus der Automatik ändern.

Hinweis: Die Cloud erreicht prepped.at über einen eingeschränkten Proxy, Live-Prüfungen laufen über den eingebauten Browser oder WebFetch. Siehe [[Startseite und Website ausbauen]] und [[Social-Media-Helfer und Videoproduktion]].
