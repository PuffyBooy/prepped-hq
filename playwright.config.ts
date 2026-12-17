import { defineConfig } from "@playwright/test";

/**
 * Playwright für die wichtigsten Abläufe (CLAUDE.md: Login, Rechte je Rolle). Die Tests laufen gegen eine laufende App
 * (E2E_URL, Standard http://localhost:3040, muss zu HQ_URL der App passen) mit einer leeren Testdatenbank. In GitHub Actions startet ci.yml App und Datenbank.
 * Lokal wird Chrome benutzt, das schon installiert ist (kein Download); in CI der mitgelieferte Chromium.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_URL ?? "http://localhost:3040",
    locale: "de-AT",
    timezoneId: "Europe/Vienna",
    channel: process.env.CI ? undefined : "chrome",
    trace: "off",
  },
});
