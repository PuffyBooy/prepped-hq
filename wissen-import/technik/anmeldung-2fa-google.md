---
titel: Anmeldung: Pflicht-2FA, Google-Login, Altersfrage
bereich: technik
---

# Anmeldung: Pflicht-2FA, Google-Login, Altersfrage

Siehe auch [[Konto und Login: Design und Entscheidungen]].

## Pflicht-2FA für große Admin-Aktionen (PR #155, gemergt 14.12.2026)

- `lib/grosse-aktion.ts`: `grosseAktionPflicht` (statt `adminPflicht`) und `grosseAktionErlaubt` für GET-Downloads. Im Browser `components/GrosseAktion.tsx` (`useGrosseAktion`, `GrosserDownload`); der Provider sitzt im Admin-Layout (ohne Pflicht keine zusätzliche Server-Anfrage, sonst gehen Schalter-Meldungen verloren).
- Bestätigung gilt 10 Minuten pro Sitzung (`session.bestaetigt_am`), per App-Code, Ersatzcode oder Passkey. Ansehen bleibt offen.
- Notfall-Aus: `ADMIN_2FA_PFLICHT=aus`. Tests laufen mit `nur-mit-faktor`.
- Regel für die Zukunft: jede neue große Admin-Aktion mit `grosseAktionPflicht` und `useGrosseAktion` absichern.
- Migration 0074; vor #158 (0075) mergen, sonst `when` anpassen (siehe [[Interaktiv-Ausbau: Physik, Chemie, Karte]]).

## Altersfrage (Entscheidung 14.12.2026)

- Pflichtfrage bei der Registrierung, auch bei "Fast fertig". Unter 14 bleibt erlaubt **mit Eltern-OK** (Karte "Ja, mit Eltern-OK").
- Alte Konten ohne Angabe sehen einmal nach dem Login ein Fenster (`components/AlterFrageFenster.tsx`).
- Das Fenster beim Hochladen wurde wieder entfernt; der Server prüft stattdessen mit `kiSperreStreng` (mind14 nicht true = wie unter 14).
- Login: Passwort ist wieder Hauptweg, Code per Mail zweiter Knopf.

## Google-Login-Fehler (PR #177, 16.12.2026)

- **Ursache:** Die Positivliste (`ERLAUBT`) in `app/api/auth/[...all]/route.ts` enthielt nicht `/sign-in/social`, `/link-social`, `/unlink-account` und `/callback/google|apple`, daher live 404. Die Zugangsdaten am Server waren gesetzt (der Knopf war sichtbar). Test p104 prüfte nur ">= 400" und verdeckte den Fehler; jetzt wird genau 403 geprüft und der Callback muss erreichbar sein.
- **Einrichtung:** Google-Cloud-Console, OAuth-Client "Web", Quelle `https://prepped.at`, Redirect `/api/auth/callback/google`; Client-ID und Secret als Umgebungswerte am Server (nie im Repo). Schalter `google_login` (Vorgabe tester).
- **Merksatz:** Neue Better-Auth-Wege, die der Browser braucht, immer in die `ERLAUBT`-Liste eintragen.
