import { expect, test, type Browser } from "@playwright/test";
import { readFileSync } from "node:fs";
import { anmelden } from "./hilfe";

/**
 * „Passwort vergessen“ mit Link aus der Mail (docs/PLAN.md, Etappe 1). Brevo ist in den Tests nicht verbunden:
 * lib/mail.ts schreibt die Mail dann in HQ_MAIL_TESTDATEI, aus der dieser Test den Link liest.
 * Läuft zuletzt, weil er Mias Passwort ändert.
 */
test.describe.configure({ mode: "serial" });

const PW = "ein-sicheres-passwort-1";
const NEUES_PW = "ein-ganz-anderes-passwort-2";

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

function mails(): { an: string; betreff: string; text: string }[] {
  const datei = process.env.HQ_MAIL_TESTDATEI;
  if (!datei) throw new Error("HQ_MAIL_TESTDATEI fehlt (scripts/e2e-lokal.sh setzt sie).");
  return readFileSync(datei, "utf-8").split("\n").filter(Boolean).map((z) => JSON.parse(z));
}

test("Link aus der Mail, neues Passwort, altes gilt nicht mehr, Link nur einmal", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  const vorher = mails().length;
  await seite.goto("/passwort-vergessen", { waitUntil: "networkidle" });
  await seite.getByLabel("E-Mail").fill("mia@prepped.at");
  await seite.getByRole("button", { name: "Link schicken" }).click();
  await expect(seite.getByRole("heading", { name: "Wir haben dir einen Link geschickt" })).toBeVisible();

  await expect.poll(() => mails().length, { timeout: 10_000 }).toBeGreaterThan(vorher);
  const mail = mails().at(-1)!;
  expect(mail.an).toBe("mia@prepped.at");
  expect(mail.betreff).toMatch(/Neues Passwort/);
  expect(mail.text).toMatch(/30 Minuten/);
  const link = mail.text.match(/https?:\/\/\S+\/passwort-neu\/\S+/)?.[0];
  expect(link, "Link in der Mail").toBeTruthy();

  await seite.goto(link as string, { waitUntil: "networkidle" });
  await seite.getByLabel("Neues Passwort").fill("kurz");
  await seite.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(seite.locator(".meldung.fehler-meldung")).toContainText("mindestens 12");
  await seite.getByLabel("Neues Passwort").fill(NEUES_PW);
  await seite.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(seite.getByRole("heading", { name: "Passwort geändert" })).toBeVisible();

  // der Link gilt nur einmal
  await seite.goto(link as string, { waitUntil: "networkidle" });
  await seite.getByLabel("Neues Passwort").fill("noch-ein-passwort-3x");
  await seite.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(seite.locator(".meldung.fehler-meldung")).toContainText("abgelaufen");

  // altes Passwort geht nicht mehr, neues schon (mit Code-Schritt, weil Mia 2FA hat)
  await seite.goto("/anmelden", { waitUntil: "networkidle" });
  await seite.getByLabel("E-Mail").fill("mia@prepped.at");
  await seite.getByLabel("Passwort", { exact: true }).fill(PW);
  await seite.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(seite.locator(".meldung.fehler-meldung")).toContainText("stimmt nicht");
  await anmelden(seite, "mia@prepped.at", NEUES_PW);
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await kontext.close();
});

test("verrät nicht, wer ein Konto hat: gleiche Antwort, aber keine Mail", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  const vorher = mails().length;
  await seite.goto("/passwort-vergessen", { waitUntil: "networkidle" });
  await seite.getByLabel("E-Mail").fill("gibt-es-nicht@example.at");
  await seite.getByRole("button", { name: "Link schicken" }).click();
  await expect(seite.getByRole("heading", { name: "Wir haben dir einen Link geschickt" })).toBeVisible();
  await seite.waitForTimeout(1500);
  expect(mails().length).toBe(vorher);
  await kontext.close();
});
