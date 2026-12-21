---
titel: Nutzungsmessung: PostHog und Sentry
bereich: technik
---

# Nutzungsmessung: PostHog und Sentry

PR #137 (gemergt 11.12.2026). Entscheidung: Cookie-Fenster und volles Tracking auch in der App statt einer schlanken Variante, dazu Sentry-Logs.

## Aufbau

- **PostHog EU** über den Proxy `/api/nutzung` (ohne IP, ohne Cookies); gebündeltes SDK (`module.full.no-external`), Speicher `localStorage` (`ph_*`), Autocapture, maskierte Replays, `identify` mit HMAC-Kennung und Rolle.
- Code: `lib/nutzung.ts`, `components/NutzungMessen.tsx`, `lib/browser/nutzung.ts`, `lib/nutzung-loeschen.ts` (bulk_delete beim Konto-Löschen).
- **Nur mit Cookie-Wahl "Statistik".** Das Cookie-Format ist jetzt Version 2 (alte "Statistik ja" werden neu gefragt; "1.s0.*" gilt weiter, E2E-Tests setzen `1.s0.c0`).

## Regeln (Datenschutz)

- Nie für Schüler:innen ohne `mind14=true` (auch "nicht beantwortet"), nie in Demo und Ansicht-Modus; gilt auch für Sentry-Replay.
- Nie auf test-, test-sc- oder staging-Umgebungen.
- **Sacré Coeur** (PR #140): nur mit `POSTHOG_SCHULE=ja`, Merkmal "installation"; empfohlen ein eigenes PostHog-Projekt. Die Schule ist Verantwortliche (Zustimmung der Schulleitung nötig).
- Sentry-Logs: nur `console.warn/error` am Server, gesäubert (`logSaeubern` in `lib/sentry-server.ts`). Metrics und Profiles bewusst aus.

## Herkunft und Messpunkte (13.12.2026)

- PostHog zeigte alles als "Germany" (Proxy ohne IP, daher Serverstandort). Fix PR #147: `lib/herkunft.ts` schlägt das Land lokal in DB-IP Lite nach (CC BY 4.0, beim Image-Build per `scripts/geoip-laden.mjs`), schickt nur Land und Kontinent und immer `$geoip_disable`; die IP wird nie weitergegeben.
- PR #148 (enthält #147): Messpunkte registrierung_fertig, funktion_genutzt, lern_erfolg, uebung/tutor_abgebrochen, suche_ohne_treffer (nie der Suchbegriff), einladung_geteilt, serverseitig ki_kosten (`lib/nutzung-server.ts`; Worker-Jobs ohne Einwilligung nicht gemessen), UTM in App-Mails (`lib/kennzeichen.ts`), Sentry-Tag `nutzung_kennung`.
- PostHog-Dashboard "Prepped: Wachstum und Nutzung" im Prepped-Projekt.

## Offen

PostHog-Konto (EU) anlegen, Schlüssel (`POSTHOG_KEY`, optional persönlicher Lese-Schlüssel und Projekt) in die `.env` von prepped.at eintragen, IP verwerfen, Aufbewahrung 12 Monate, Auftragsverarbeitung (Anleitung `docs/posthog.md`). Folge: Die Nutzungsdaten sind derzeit fast leer, siehe [[Feature-Inventur und Schalter-Bereinigung]]. Das HQ will PostHog später einbetten, siehe [[Prepped HQ: Ziel und Entscheidungen]].
