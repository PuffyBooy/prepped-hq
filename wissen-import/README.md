# Wissen-Import

Markdown-Seiten für die Seite „Wissen“ im HQ (aus Projekt-Notizen und Repo-Doku, Stand 21.12.2026, ohne Geheimnisse und private Angaben).
Einspielen am Server: `docker compose run --rm hq-app node_modules/.bin/tsx --conditions=react-server scripts/wissen-import.ts`
(oder lokal `npm run wissen:import`). Mehrfaches Ausführen ist unschädlich; vorhandene Seiten bekommen eine neue Fassung.
