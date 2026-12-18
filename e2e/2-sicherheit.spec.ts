import { expect, test, type Browser } from "@playwright/test";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { geheimnisMerken, zustandLesen } from "./zustand";

/**
 * „Fertig, wenn“ der Etappe 1, Teil 2: 2FA lässt sich einrichten und vom Owner zur Pflicht machen, und jede dieser
 * Aktionen steht im Protokoll. Läuft nach 1-einladung.spec.ts (dort entsteht Mia).
 */
test.describe.configure({ mode: "serial" });

const PW = "ein-sicheres-passwort-1";
let alexTotp = "";

/** Der Schlüssel der Authenticator-App von Alex, gemerkt aus dem Einrichten-Test */
async function alexSchluessel() {
  return alexTotp;
}

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

test("Mia richtet 2FA ein und meldet sich danach mit Code an", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByText("Tipp: Richte 2FA ein (freiwillig)")).toBeVisible();
  await seite.getByRole("link", { name: "Jetzt einrichten" }).click();
  await seite.getByLabel("Dein Passwort").fill(PW);
  await seite.getByRole("button", { name: "2FA einrichten" }).click();
  const schluessel = (await seite.locator("code").first().innerText()).trim();
  geheimnisMerken("mia-totp", schluessel);
  await seite.getByLabel(/6-stelligen Code/).fill(totpCode(schluessel));
  await seite.getByRole("button", { name: "Bestätigen und einschalten" }).click();
  await expect(seite.getByText("2FA ist jetzt eingeschaltet")).toBeVisible();
  const ersatz = (await seite.getByRole("list", { name: "Ersatzcodes" }).getByRole("listitem").first().innerText()).trim();
  expect(ersatz).toMatch(/^[A-Za-z0-9-]{8,}$/);
  expect(await seite.getByRole("list", { name: "Ersatzcodes" }).getByRole("listitem").count()).toBe(10);
  geheimnisMerken("mia-ersatzcode", ersatz);

  // abmelden und neu anmelden: Jetzt kommt Schritt 2
  await seite.getByRole("button", { name: "Abmelden" }).click();
  await expect(seite).toHaveURL(/\/anmelden/);
  await anmelden(seite, "mia@prepped.at", PW);
  await expect(seite.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await seite.getByLabel("Code aus der App").fill("000000");
  await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(seite.getByRole("alert")).toBeVisible();
  await seite.getByLabel("Code aus der App").fill(totpCode(schluessel));
  await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await kontext.close();
});

test("Alex kann die Pflicht nicht einschalten, solange er selbst keine 2FA hat", async ({ page }) => {
  await anmelden(page, "alex@prepped.at", zustandLesen().alexPw);
  await page.goto("/team?tab=rechte", { waitUntil: "networkidle" });
  const schalter = page.getByRole("switch");
  await expect(schalter).toHaveText("Aus");
  await schalter.click();
  await expect(page.locator(".meldung.fehler-meldung")).toContainText("Richte zuerst selbst 2FA");
  await expect(schalter).toHaveText("Aus");
});

test("Alex richtet 2FA ein und macht sie zur Pflicht: Jonas muss sie zuerst einrichten", async ({ browser, page }) => {
  await anmelden(page, "alex@prepped.at", zustandLesen().alexPw);
  await page.goto("/konto", { waitUntil: "networkidle" });
  await page.getByLabel("Dein Passwort").fill(zustandLesen().alexPw);
  await page.getByRole("button", { name: "2FA einrichten" }).click();
  const schluessel = (await page.locator("code").first().innerText()).trim();
  alexTotp = schluessel;
  geheimnisMerken("alex-totp", schluessel);
  await page.getByLabel(/6-stelligen Code/).fill(totpCode(schluessel));
  await page.getByRole("button", { name: "Bestätigen und einschalten" }).click();
  await expect(page.getByText("2FA ist jetzt eingeschaltet")).toBeVisible();

  await page.goto("/team?tab=rechte", { waitUntil: "networkidle" });
  const schalter = page.getByRole("switch");
  await expect(schalter).toHaveText("Aus");
  await schalter.click();
  await expect(schalter).toHaveText("An");

  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite).toHaveURL(/\/konto/);
  await expect(seite.getByText(/verlangt 2FA für alle/).first()).toBeVisible();
  // andere Seiten führen zurück zur Einrichtung, bis 2FA da ist
  await seite.goto("/chat");
  await expect(seite).toHaveURL(/\/konto\?pflicht=1/);
  await kontext.close();
});

test("alles steht im Protokoll", async ({ page }) => {
  // Alex hat jetzt 2FA: Die Anmeldung fragt nach dem Code, den es im Test aus dem Schlüssel gibt
  await anmelden(page, "alex@prepped.at", zustandLesen().alexPw);
  await expect(page.getByRole("heading", { name: "Bestätigen" })).toBeVisible();
  await page.getByLabel("Code aus der App").fill(totpCode(await alexSchluessel()));
  await page.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await page.goto("/team?tab=protokoll");
  const tabelle = page.getByRole("table", { name: "Protokoll" });
  for (const text of [/Eingeladen als Social Media/, /Eingeladen als Extern/, /Konto über Einladung angelegt/, /2FA eingeschaltet/, /2FA-Pflicht für alle: eingeschaltet/]) {
    await expect(tabelle.getByText(text).first(), String(text)).toBeVisible();
  }
});
