---
titel: Handy- und iPad-Tests
bereich: technik
---

# Handy- und iPad-Tests

Anlass 15.12.2026: viele Fehler auf iPad und Handy; die Fach-Pflicht bei "Wofür baust du?" störte.

## Gebaut (PR #165, Sammel-PR #170, gemergt 16.12.2026)

- `/hochladen`: Vorgabe "Nur für mich, die KI erkennt das Fach" (Fach leer, privat; die KI wählt nur sichtbare Fächer und legt kein neues an). Im Assistenten `/erste-seite` der Chip "Weiß ich nicht" (nur für Schüler:innen).
- CSS-Korrekturen in `app/mobil-{schwebend,tutor,konto,admin}.css` (in `layout.tsx` zuletzt geladen).
- **Test p210:** Rundgang über 35 Seiten mit iPhone SE (320), iPhone 13, iPad Mini und iPad Pro quer. WebKit nur für iPhone 13 und iPad hochkant. Die CI installiert WebKit; Bilder liegen als Artifact "handy-ipad-bilder".
- **Hero am iPad hochkant** (PR #174, 16.12.): Die Startseite nutzte nur die linke Hälfte; jetzt Bühne neben Text bei 761-1100 px per `zoom` in `basis.css`.

## Lehren

- `lib/csp.ts`: `upgrade-insecure-requests` nur setzen, wenn `BETTER_AUTH_URL` nicht mit `http://` beginnt, sonst lädt WebKit in der CI kein CSS/JS.
- Der versteckte native `<select>` (`.auswahl-nativ`) machte Seiten in Safari breiter; Lösung `contain: paint`.
- WebKit lokal: `PLAYWRIGHT_BROWSERS_PATH` setzen, WebKit und Abhängigkeiten installieren, Chromium-Ordner dorthin verlinken.
- Login auf dem Dev-Server (anderer Port) scheitert mit "Invalid origin", weil `BETTER_AUTH_URL` auf den Hauptport zeigt: über den Hauptport einloggen, das Cookie gilt auch für den anderen Port.
- Der Commit "Referenzbilder übernehmen" (GITHUB_TOKEN) startet PR-Läufe nur mit "action_required"; ein Mensch muss in GitHub "Approve and run" klicken. p155 war einmal wackelig, p192 wurde stabilisiert; p114 (Pixelvergleich) ist lokal rot und gilt nur in der CI.

## Echte Geräte

- BrowserStack ist verbunden (Plan "Automate Mobile", 1 Sitzung parallel); gesteuert wird echtes Safari per Geräte-Sitzung (anlegen, navigieren, Screenshot, Status setzen, löschen). Verfügbar: iPad Air 13 (2025) mit iOS 18; iPad 10. Generation mit iOS 26 wurde abgelehnt. LambdaTest steht als Alternative bereit.
- Rundgang 16.12. (iPhone 15, iPad Air): öffentliche Seiten sauber. Eingeloggte Seiten bräuchten ein eigenes Testkonto, noch nicht geklärt.
- Vorher/Nachher-Bilder in den Projektdateien unter `handy-ipad/` (echt: `handy-ipad/echt/`).

Verwandt: [[Leistung, Alarme und Fehlerüberwachung]].
