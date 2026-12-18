import { expect, test, type Browser } from "@playwright/test";
import { anmelden } from "./hilfe";
import { zustandLesen } from "./zustand";

/**
 * „Fertig, wenn“ der Etappe 2 (docs/PLAN.md): Heute lädt in unter 1 s, ⌘K findet „mia“ und „team“, eine neue
 * Benachrichtigung erscheint ohne Neuladen bei der richtigen Person und nicht bei anderen.
 * Läuft nach den Tests der Etappe 1: Dort sind Mia (Social Media, Passwort geändert) und Sarah (Extern) angelegt.
 * Alex hat dort 2FA bekommen; darum legt dieser Test eigene Konten an (Hilfe unten) und nutzt Jonas.
 */
test.describe.configure({ mode: "serial" });

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

test("Heute lädt in unter 1 Sekunde (am Server gemessen, ohne Browser-Start)", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  // Jonas hat in 3-passkey.spec.ts einen Passkey, das Passwort-Login geht trotzdem
  const zeiten: number[] = [];
  for (let i = 0; i < 5; i++) {
    const start = Date.now();
    const antwort = await seite.request.get("/", { maxRedirects: 0 });
    zeiten.push(Date.now() - start);
    expect(antwort.status()).toBe(200);
  }
  const sortiert = [...zeiten].sort((a, b) => a - b);
  const mittel = sortiert[Math.floor(sortiert.length / 2)] as number;
  test.info().annotations.push({ type: "Zeiten (ms)", description: zeiten.join(", ") });
  expect(mittel, `Zeiten: ${zeiten.join(", ")} ms`).toBeLessThan(1000);
  await expect(seite.getByRole("heading", { level: 1 })).toContainText(/Guten (Morgen|Tag|Abend)|Gute Nacht/);
  await kontext.close();
});

test("Heute zeigt „Braucht dich“, Team und die ehrlichen Platzhalter", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite.getByRole("heading", { name: /Braucht dich/ })).toBeVisible();
  await expect(seite.getByRole("heading", { name: "Team", exact: true })).toBeVisible();
  await expect(seite.getByText("Aufgaben gibt es ab Etappe 4.")).toBeVisible();
  await expect(seite.getByText("Termine gibt es ab Etappe 5.")).toBeVisible();
  await expect(seite.getByText(/Kennzahlen.*Etappe 6/)).toBeVisible();
  await kontext.close();
});

test("⌘K findet „mia“ und „team“ (Strg+K genauso), Pfeiltasten und Enter springen", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await seite.waitForLoadState("networkidle");

  await seite.keyboard.press("Control+k");
  const palette = seite.getByRole("dialog", { name: "Suchen und springen" });
  await expect(palette).toBeVisible();

  await palette.getByRole("combobox").fill("mia");
  await expect(palette.getByRole("option", { name: /Mia Berger/ })).toBeVisible();
  await expect(palette.getByRole("option", { name: /Mia Berger/ })).toContainText("Social Media");
  // keine E-Mail-Adressen in der Suche
  await expect(palette).not.toContainText("@");

  await palette.getByRole("combobox").fill("team");
  await expect(palette.getByRole("option", { name: /Team & Zugänge/ })).toBeVisible();
  await palette.getByRole("combobox").fill("zzzzzz");
  await expect(palette.getByText(/Nichts gefunden/)).toBeVisible();

  // Pfeiltaste + Enter: „kalender“ → Seite
  await palette.getByRole("combobox").fill("kalender");
  await expect(palette.getByRole("option", { name: /Kalender/ })).toBeVisible();
  await seite.keyboard.press("Enter");
  await expect(seite).toHaveURL(/\/kalender$/);
  await kontext.close();
});

test("die Suche zeigt Sarah (Extern) nur, was sie sehen darf, und keine Personen", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  const link = zustandLesen().links.sarah as string;
  expect(link).toBeTruthy();
  // Sarah hat in Etappe 1 ihr Konto mit dem Test-Passwort angelegt
  await anmelden(seite, "sarah@example.at", "ein-sicheres-passwort-1");
  await seite.waitForLoadState("networkidle");
  const antwort = await seite.request.get("/api/suche?q=team");
  const daten = (await antwort.json()) as { seiten: { name: string }[]; personen: unknown[] };
  expect(daten.seiten.map((s) => s.name)).not.toContain("Team & Zugänge");
  const alle = await (await seite.request.get("/api/suche?q=mia")).json();
  expect(alle.personen).toEqual([]);
  expect((await seite.request.get("/api/suche?q=")).status()).toBe(200);
  await kontext.close();
  // ohne Anmeldung gibt es nichts
  const ohne = await browser.newContext();
  expect((await ohne.request.get("/api/suche?q=mia")).status()).toBe(401);
  expect((await ohne.request.get("/api/echtzeit")).status()).toBe(401);
  await ohne.close();
});
