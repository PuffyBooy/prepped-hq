import { expect, test, type Browser } from "@playwright/test";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Offene Punkte aus docs/PLAN.md, Etappe 1: „Gerät 30 Tage vertrauen“ und Anmelden mit Ersatzcode.
 * Mia hat aus 2-sicherheit.spec.ts schon 2FA; Schlüssel und Ersatzcode liegen im Zustand der Tests.
 */
test.describe.configure({ mode: "serial" });

const PW = "ein-sicheres-passwort-1";

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

test("„Gerät 30 Tage vertrauen“: Mit Haken fragt dasselbe Gerät nicht mehr nach dem Code", async ({ browser }) => {
  const schluessel = zustandLesen().geheimnisse["mia-totp"] as string;
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await expect(seite.getByLabel("Diesem Gerät 30 Tage vertrauen")).toBeChecked();
  await seite.getByLabel("Code aus der App").fill(totpCode(schluessel));
  await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await seite.getByRole("button", { name: "Abmelden" }).click();
  await expect(seite).toHaveURL(/\/anmelden/);

  // zweite Anmeldung am selben Gerät: gleich drin, kein Code
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toHaveCount(0);

  const vertrauen = (await kontext.cookies()).find((c) => c.name.includes("trust_device"));
  expect(vertrauen, "Cookie für das vertraute Gerät").toBeTruthy();
  const tage = ((vertrauen?.expires ?? 0) - Date.now() / 1000) / 86400;
  expect(tage).toBeGreaterThan(29);
  expect(tage).toBeLessThan(31);
  await kontext.close();
});

test("ohne Haken fragt das Gerät beim nächsten Mal wieder nach dem Code", async ({ browser }) => {
  const schluessel = zustandLesen().geheimnisse["mia-totp"] as string;
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await seite.getByLabel("Diesem Gerät 30 Tage vertrauen").uncheck();
  await seite.getByLabel("Code aus der App").fill(totpCode(schluessel));
  await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await seite.getByRole("button", { name: "Abmelden" }).click();
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await kontext.close();
});

test("Anmelden mit Ersatzcode: geht einmal, danach ist der Code verbraucht", async ({ browser }) => {
  const ersatz = zustandLesen().geheimnisse["mia-ersatzcode"] as string;
  const erster = await neuerKontext(browser);
  await anmelden(erster.seite, "mia@prepped.at", PW);
  await expect(erster.seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await erster.seite.getByRole("button", { name: "Ersatzcode verwenden" }).click();
  await erster.seite.getByLabel("Ersatzcode").fill(ersatz);
  await erster.seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(erster.seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await erster.kontext.close();

  const zweiter = await neuerKontext(browser);
  await anmelden(zweiter.seite, "mia@prepped.at", PW);
  await expect(zweiter.seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await zweiter.seite.getByRole("button", { name: "Ersatzcode verwenden" }).click();
  await zweiter.seite.getByLabel("Ersatzcode").fill(ersatz);
  await zweiter.seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(zweiter.seite.locator(".meldung.fehler-meldung")).toBeVisible();
  await expect(zweiter.seite.getByRole("navigation", { name: "Hauptmenü" })).toHaveCount(0);
  await zweiter.kontext.close();
});
