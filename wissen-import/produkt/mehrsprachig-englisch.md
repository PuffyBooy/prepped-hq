---
titel: Wissen: Mehrsprachigkeit und Englisch
bereich: produkt
---

# Mehrsprachigkeit und Englisch

Einschätzung vom 11.12.2026. Wunsch: Prepped soll auch für Englischsprachige funktionieren (Browser-Sprache erkennen und vorschlagen, englische Ratgeber zum Beispiel für Reddit, Podcast auf Englisch). Es soll kein zweiter Ableger entstehen, sondern ein echtes Mehrsprachen-System, in dem weitere Sprachen leicht dazukommen.

## Befund zu Beginn

Alles war hart auf Deutsch (rund 470 Dateien, kein i18n, `lang="de"`). Der Tutor-Prompt sagte „Antworte immer auf Deutsch“ (`lib/tutor.ts`). Ein Podcast existierte (`lib/podcast.ts`, ElevenLabs v4, Skript fest Deutsch). Ratgeber lagen in `lib/ratgeber/artikel` (14 Stück).

## Entscheidung und Aufbau

Empfohlen war next-intl. Gebaut wurde stattdessen ein eigenes System:

- `proxy.ts` schreibt `/en/<slug>` intern auf die deutsche Seite um und setzt den Header `x-prepped-sprache` (nur der Proxy darf ihn setzen). Abfrage per `spracheAktuell()` in `lib/sprache-server.ts`.
- Sprachdateien `texte.ts` liegen neben den Seiten (Typ `Sprachdatei<T>`). Adressen stehen in `lib/sprache.ts` (SEITEN), etwa /en/pricing, /en/features, /en/how-it-works, /en/for-schools, /en/faq, /en/contact, /en/guides, /en/privacy, /en/terms, /en/imprint.
- Cookie `prepped_sprache` merkt die Wahl. Automatische Umleitung nur ohne Login und nur auf feste Seiten, sonst ein Banner. Deutsch ohne Präfix.
- Englische Ratgeber in `lib/ratgeber/en` (7). Rechtstexte EN sind Übersetzungen, die deutsche Fassung ist maßgeblich.
- Neue öffentliche Seiten müssen in `lib/sitemap-liste.ts` und gegebenenfalls in SEITEN eingetragen werden. Der Matura-Countdown bleibt deutsch.

## Etappen und Stand

1. **Öffentlich EN, Ratgeber, Rechtstexte, Tutor und Podcast EN** (PR #143, gemergt 12.12.2026 10:00): Tutor antwortet in der Sprache der Person, der Podcast im Fach Englisch auf Englisch.
2. **App für Schüler:innen EN** (ebenfalls in #143): `user.sprache` (Migration 0066), Umschalter in Fußzeile und Konto, Server-Meldungen bleiben deutsch und werden beim Anzeigen übersetzt (`lib/texte/meldungen/<bereich>.ts`). Mails haben eine englische Fassung (Feld `en`).
3. **Lehrkraft und Admin EN** (PR #144, gemergt 12.12.2026 20:33).
4. Eigener Markt (zum Beispiel IB) später. UK/US werden nicht empfohlen.

Bleibt deutsch: Lerninhalte, KI-Bewertung bei Übungen (Prompts sagen „auf Deutsch“), feste Tutor-Startfragen (`lib/tutor-start.ts`, werden per exaktem Text erkannt).

## Regeln für neue Arbeit

- Alle neuen Texte immer auf Deutsch und Englisch in `texte.ts` anlegen (auch für Lehrkraft und Admin).
- `texte.ts`, die Client-Komponenten importieren, dürfen nichts aus server-only `lib/` importieren (sonst 500), Werte dort kopieren.
- KI-Stimmen im Podcast kennzeichnen (EU AI Act, Art. 50). Kommerzielle Nutzung braucht ein bezahltes ElevenLabs-Abo.
- Sammel-PRs statt vieler kleiner PRs mit Konflikten.

## Offen

Neue „Selbst bauen“-Texte (PR 145/146) sind noch nicht übersetzt.

Verwandt: [[Wissen: Copy-Audit und weniger Text]].
