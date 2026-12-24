import { expect, test, type Browser, type Page } from "@playwright/test";
import { anmelden, erklaerungZustimmen, menuePunkte } from "./hilfe";
import { linkMerken, zustandLesen } from "./zustand";

/**
 * „Fertig, wenn“ der Etappe 1 (docs/PLAN.md), Teil 1: Alex lädt Mia (Social Media) und Sarah (Extern bis 31.1.2027)
 * ein, beide können sich anmelden, Sarah sieht im Menü nur Social Media und Marken-Ordner und bekommt bei direktem
 * Aufruf anderer Seiten „Kein Zugriff“. Teil 2 (2FA, Pflicht, Protokoll) steht in 2-sicherheit.spec.ts.
 */
test.describe.configure({ mode: "serial" });

export const PW = "ein-sicheres-passwort-1";

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

async function einladen(seite: Page, mail: string, rolle: string, bis?: string) {
  await seite.goto("/team");
  await seite.getByRole("button", { name: "+ Person hinzufügen" }).click();
  const dialog = seite.getByRole("dialog");
  await dialog.getByLabel("E-Mail").fill(mail);
  await dialog.getByLabel("Rolle").selectOption({ label: rolle });
  if (bis) await dialog.getByLabel(/Zugriff bis/).fill(bis);
  await dialog.getByRole("button", { name: "Hinzufügen und Link erstellen" }).click();
  // Brevo ist in den Tests nicht verbunden: Der Dialog zeigt den Link zum Kopieren
  const link = await dialog.getByLabel("Einladungslink").inputValue();
  await dialog.getByRole("button", { name: "Fertig" }).click();
  return link;
}

test("Alex lädt Mia und Sarah ein", async ({ page }) => {
  await anmelden(page, "alex@prepped.at", zustandLesen().alexPw);
  await expect(page.getByRole("heading", { name: "Heute" })).toBeVisible();
  linkMerken("mia", await einladen(page, "mia@prepped.at", "Social Media"));
  linkMerken("sarah", await einladen(page, "sarah@example.at", "Extern", "2027-01-31"));
  await page.goto("/team");
  await expect(page.getByText("mia@prepped.at")).toBeVisible();
  await expect(page.getByText("sarah@example.at")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Offene Einladungen \(2\)/ })).toBeVisible();
});

test("Externe brauchen ein Ablaufdatum", async ({ page }) => {
  await anmelden(page, "alex@prepped.at", zustandLesen().alexPw);
  await page.goto("/team");
  await page.getByRole("button", { name: "+ Person hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("E-Mail").fill("noch-eine@example.at");
  await dialog.getByLabel("Rolle").selectOption({ label: "Extern" });
  await dialog.getByRole("button", { name: "Hinzufügen und Link erstellen" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Ablaufdatum");
});

test("Mia nimmt die Einladung an und meldet sich an", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  const link = zustandLesen().links.mia as string;
  await seite.goto(link);
  await expect(seite.getByRole("heading", { name: /lädt dich als Social Media/ })).toBeVisible();
  await seite.getByLabel("Name").fill("Mia Berger");
  await seite.getByLabel("Passwort").fill(PW);
  await seite.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(seite.getByText("Bitte bestätige die Datenschutzhinweise.")).toBeVisible();
  await seite.getByLabel(/Datenschutzhinweise/).check();
  await seite.getByRole("button", { name: "Konto anlegen" }).click();
  // Neue Konten stimmen zuerst der Mitarbeitererklärung zu: Bis dahin bleibt das HQ zu (auch bei direktem Aufruf)
  await expect(seite).toHaveURL(/\/erklaerung$/);
  await seite.goto("/team");
  await expect(seite).toHaveURL(/\/erklaerung$/);
  await expect(seite.getByRole("button", { name: "Weiter" })).toBeDisabled();
  await seite.getByRole("link", { name: "Mitarbeitererklärung" }).click();
  await expect(seite.getByRole("heading", { name: "Mitarbeitererklärung" })).toBeVisible();
  await seite.getByRole("link", { name: "Zurück" }).click();
  await erklaerungZustimmen(seite);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await expect(seite.getByText("Mia Berger").first()).toBeVisible();
  // derselbe Link ein zweites Mal: benutzt
  await seite.goto(link);
  await expect(seite.getByRole("heading", { name: "Diese Einladung gilt nicht mehr" })).toBeVisible();
  await kontext.close();
});

test("Sarah (Extern) sieht nur Social Media und Marken-Ordner und bekommt sonst „Kein Zugriff“", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await seite.goto(zustandLesen().links.sarah as string);
  await expect(seite.getByText(/Zugang bis 31\.01\.2027/)).toBeVisible();
  await seite.getByLabel("Name").fill("Sarah Wimmer");
  await seite.getByLabel("Passwort").fill(PW);
  await seite.getByLabel(/Datenschutzhinweise/).check();
  await seite.getByRole("button", { name: "Konto anlegen" }).click();
  await erklaerungZustimmen(seite);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();

  // „Heute“ ist für Externe nicht erlaubt: Sie landen auf der ersten erlaubten Seite
  await expect(seite).toHaveURL(/\/social$/);
  expect(await menuePunkte(seite)).toEqual(["Social Media", "Marken-Ordner"]);

  // Direkter Aufruf anderer Seiten: „Kein Zugriff“ mit Status 403, nicht nur ein ausgeblendeter Menüpunkt
  for (const pfad of ["/team", "/chat", "/postfach", "/nutzer", "/zahlen"]) {
    const antwort = await seite.goto(pfad);
    expect(antwort?.status(), pfad).toBe(403);
    await expect(seite.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  }
  expect((await seite.goto("/marke"))?.status()).toBe(200);
  await kontext.close();
});

test("Jonas (Entwicklung) darf das Team nicht verwalten", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  expect((await seite.goto("/team"))?.status()).toBe(403);
  await kontext.close();
});
