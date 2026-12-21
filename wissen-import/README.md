# Wissen-Import

Markdown-Seiten für die Seite „Wissen“ im HQ (aus Projekt-Notizen und Repo-Doku, Stand 21.12.2026, ohne Geheimnisse und private Angaben).
Einspielen am Server: `docker compose run --rm hq-app node_modules/.bin/tsx --conditions=react-server scripts/wissen-import.ts`
(oder lokal `npm run wissen:import`). Mehrfaches Ausführen ist unschädlich; vorhandene Seiten bekommen eine neue Fassung.

## Social-Handbuch (Ordner `social/`)

Zehn Seiten „Social-Handbuch“ und „Social: …“ im Bereich Marketing. Sie werden mit dem normalen Wissen-Import mit eingespielt.
Die Beispieldateien dazu (Logos als PNG, Beispielvideos je Stil, Standbilder, Karussell- und LinkedIn-Beispiele) kommen mit
`npm run marke:import <entpackter Stilguide-Ordner>` in den Marken-Ordner (Beschreibung im Kopf von `scripts/marke-import.ts`).
