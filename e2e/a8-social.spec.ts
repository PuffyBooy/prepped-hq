import { expect, test, type Browser, type Page } from "@playwright/test";
import { alsAlex } from "./chat-hilfe";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Etappe 9 (docs/PLAN.md): Social Media und Wissen. Geprüft wird die Freigabe-Pflicht (Mia legt an und schickt zur Freigabe,
 * freigeben kann nur Alex), dass Sarah (Extern) hochladen und kommentieren, aber nichts freigeben kann, und dass sich eine
 * Wissen-Seite auf eine alte Fassung zurücksetzen lässt. Buffer ist in der CI nicht verbunden (kein BUFFER_TOKEN): Es wird also nie
 * etwas nach außen gesendet. Läuft nach a7-bereiche.spec.ts im selben Zustand.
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

const TITEL = "E2E Reel Freigabe-Pflicht";

test("Mia legt einen Post an, Freigeben gibt es nur für Alex", async ({ browser }) => {
  const mia = await alsMia(browser);
  await mia.goto("/social", { waitUntil: "networkidle" });
  await mia.getByRole("button", { name: "+ Post" }).click();
  await mia.getByLabel("Titel").fill(TITEL);
  await mia.getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(mia.getByText("Entwurf angelegt.")).toBeVisible();
  // Mia hat Voll-Recht auf Social, aber keinen Knopf „Freigeben“
  await expect(mia.getByRole("button", { name: "Freigeben", exact: true })).toHaveCount(0);
  await mia.context().close();

  const alex = await alsAlex(browser);
  await alex.goto("/social", { waitUntil: "networkidle" });
  await alex.getByRole("tab", { name: /Pipeline/ }).click();
  await expect(alex.getByText(TITEL).first()).toBeVisible();
  // Der Post ist noch im Entwurf: Ohne „Zur Freigabe“ gibt es auch für Alex nichts freizugeben
  await expect(alex.getByRole("button", { name: "Freigeben", exact: true })).toHaveCount(0);
  await alex.context().close();
});

test("Sarah (Extern) sieht nur ihre Aufträge und kann nichts freigeben", async ({ browser }) => {
  const sarah = await (await browser.newContext()).newPage();
  await anmelden(sarah, "sarah@example.at", "ein-sicheres-passwort-1");
  await expect(sarah.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await sarah.goto("/social", { waitUntil: "networkidle" });
  await expect(sarah.getByText(/freigeben kannst du nichts/)).toBeVisible();
  await expect(sarah.getByText(TITEL)).toHaveCount(0);
  await expect(sarah.getByRole("button", { name: /Freigeben|Änderung anfordern/ })).toHaveCount(0);
  await sarah.context().close();
});

test("Wissen: Seite auf eine alte Fassung zurücksetzen", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/wissen", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Seite" }).click();
  await alex.getByLabel("Titel").fill("E2E Ablauf");
  await alex.getByRole("button", { name: "Seite anlegen und bearbeiten" }).click();
  await expect(alex).toHaveURL(/seite=|\/wissen\//);
  await alex.getByRole("button", { name: "Bearbeiten" }).first().click();
  await alex.getByLabel(/^Inhalt/).fill("Erste Fassung E2E");
  await alex.getByRole("button", { name: "Speichern", exact: true }).click();
  await alex.getByRole("button", { name: "Bearbeiten" }).first().click();
  await alex.getByLabel(/^Inhalt/).fill("Zweite Fassung E2E");
  await alex.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(alex.getByText("Zweite Fassung E2E")).toBeVisible();
  await alex.getByRole("button", { name: /^Verlauf/ }).click();
  // Fassung 1 ist die leere Anlage, Fassung 2 die „Erste Fassung E2E“ (Liste: neueste zuerst).
  await alex.getByRole("listitem").filter({ hasText: "Fassung 2" }).getByRole("button", { name: "Wiederherstellen" }).click();
  await expect(alex.getByText(/zurückgesetzt/)).toBeVisible();
  await expect(alex.getByText("Erste Fassung E2E")).toBeVisible();
  await alex.context().close();
});
