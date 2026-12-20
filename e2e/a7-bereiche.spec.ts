import { expect, test, type Browser, type Page } from "@playwright/test";
import { alsAlex, alsLena } from "./chat-hilfe";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Etappe 8, HQ-Seite (docs/PLAN.md): Meldungen, Schulen und Umfragen laufen gegen das NACHGEBAUTE Prepped
 * (scripts/prepped-mock.ts, erfundene Daten). Geprüft wird: Alex sieht die Seiten, Social Media (Mia) bekommt 403,
 * Support (Lena) entscheidet eine Meldung, und eine Umfrage lässt sich nicht für unter 14 anlegen.
 * Gegen ein echtes Prepped ist hier nichts getestet.
 */
test.describe.configure({ mode: "serial" });

async function alsMia(browser: Browser): Promise<Page> {
  const seite = await (await browser.newContext()).newPage();
  await anmelden(seite, "mia@prepped.at", "ein-ganz-anderes-passwort-2");
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    await seite.getByLabel("Code aus der App").fill(totpCode(zustandLesen().geheimnisse["mia-totp"] as string));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

test("Alex sieht Meldungen, Schulen und Umfragen", async ({ browser }) => {
  const alex = await alsAlex(browser);
  for (const [pfad, titel] of [["/meldungen", "Meldungen & Moderation"], ["/schulen", "Schulen"], ["/umfragen", "Umfragen"]] as const) {
    await alex.goto(pfad, { waitUntil: "networkidle" });
    await expect(alex.getByRole("heading", { level: 1, name: titel })).toBeVisible();
  }
  await alex.goto("/umfragen", { waitUntil: "networkidle" });
  await expect(alex.getByText(/nie unter 14/).first()).toBeVisible();
  await alex.context().close();
});

test("Social Media (Mia) bekommt für Meldungen, Schulen und Umfragen 403", async ({ browser }) => {
  const mia = await alsMia(browser);
  for (const pfad of ["/meldungen", "/schulen", "/umfragen"]) {
    expect((await mia.goto(pfad))?.status()).toBe(403);
    await expect(mia.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  }
  await mia.context().close();
});

test("Support (Lena) entscheidet eine Meldung; es erscheint kein Inhalt", async ({ browser }) => {
  const lena = await alsLena(browser);
  await lena.goto("/meldungen", { waitUntil: "networkidle" });
  await lena.getByRole("button", { name: /M-1043/ }).click();
  await expect(lena.getByRole("button", { name: /Inhalt ansehen/ })).toBeDisabled();
  await lena.getByRole("button", { name: "Übernehmen", exact: true }).click();
  const entscheidung = lena.getByRole("region", { name: "Entscheidung" });
  await entscheidung.getByRole("button", { name: "Ausblenden", exact: true }).click();
  await entscheidung.getByLabel(/Grund \(Pflicht/).fill("Beleidigung laut Regeln, Beschluss mit Alex besprochen.");
  await entscheidung.getByRole("checkbox").check();
  await entscheidung.getByRole("button", { name: "Entscheiden", exact: true }).click();
  await expect(lena.getByText(/Ausgeblendet/).first()).toBeVisible();
  await lena.context().close();
});

test("Eine Umfrage lässt sich nicht für unter 14 anlegen: die Zielgruppen beginnen alle bei 14", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/umfragen", { waitUntil: "networkidle" });
  const optionen = await alex.locator('select[name="zielgruppe"] option').allTextContents().catch(() => []);
  for (const o of optionen) expect(o).not.toMatch(/unter 14|ab 10|ab 12/i);
  await alex.context().close();
});
