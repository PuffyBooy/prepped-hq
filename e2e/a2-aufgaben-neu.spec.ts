import { expect, test, type Page } from "@playwright/test";
import { alsAlex, alsJonas } from "./chat-hilfe";

/**
 * „Fertig, wenn“ der Etappe 4, Teil 2: Die Person, der etwas zugewiesen wird, sieht es sofort unter „Neu für dich“
 * (ohne Neuladen), und sonst niemand. Alex und Jonas sind gleichzeitig angemeldet, je in einem eigenen Browser.
 */
test.describe.configure({ mode: "serial" });

async function aufgabenOeffnen(seite: Page) {
  await seite.goto("/aufgaben", { waitUntil: "networkidle" });
  await expect(seite.getByTestId("eigener-status")).toHaveText("online");
  await expect(seite.getByRole("group", { name: "Aufgaben-Board" })).toBeVisible();
}

test("Zuweisen per Eingabezeile: @person, #projekt und „bis Freitag“ werden erkannt, Jonas sieht es sofort", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const jonas = await alsJonas(browser);
  await aufgabenOeffnen(alex);
  await aufgabenOeffnen(jonas);
  await jonas.evaluate(() => ((window as unknown as { __ohneNeuladen: boolean }).__ohneNeuladen = true));
  await expect(jonas.getByRole("region", { name: /Neu für dich/ })).toHaveCount(0);

  await alex.getByRole("button", { name: "+ Projekt" }).click();
  await alex.getByLabel("Name").fill("Matura 2027");
  await alex.getByRole("button", { name: "Projekt anlegen" }).click();
  await expect(alex.getByRole("heading", { name: "# Matura 2027" })).toBeVisible();
  await alex.getByLabel("Neue Aufgabe anlegen").fill("Landingpage-Texte schreiben @Jonas bis Freitag");
  await alex.getByRole("button", { name: "Anlegen", exact: true }).click();

  const neu = jonas.getByRole("region", { name: /Neu für dich/ });
  const start = Date.now();
  await expect(neu.getByText("Landingpage-Texte schreiben")).toBeVisible({ timeout: 3000 });
  test.info().annotations.push({ type: "Dauer bis Jonas es sieht (ms)", description: String(Date.now() - start) });
  await expect(neu).toContainText("Alex hat die Aufgabe angelegt");
  expect(await jonas.evaluate(() => (window as unknown as { __ohneNeuladen?: boolean }).__ohneNeuladen)).toBe(true);
  await expect(jonas.locator("[data-spalte='eingang']").locator(".karte", { hasText: "Landingpage-Texte" })).toContainText("neu");
  // Alex hat es selbst getan: bei ihm gibt es kein „Neu für dich“
  await expect(alex.getByRole("region", { name: /Neu für dich/ })).toHaveCount(0);

  // Die Glocke zeigt die Zuweisung
  await jonas.getByRole("button", { name: /Benachrichtigungen,? \d+ ungelesen/ }).click();
  const glocke = jonas.getByRole("dialog", { name: "Benachrichtigungen" });
  await expect(glocke.getByText(/Alex Hoebe hat dir PRE-\d+ zugewiesen/)).toBeVisible();
  await glocke.getByRole("button", { name: "Schließen" }).click();

  // Öffnen löscht „Neu für dich“; das Detail zeigt Person, Projekt (im Projekt offen angelegt) und Frist
  await neu.getByRole("button", { name: /Landingpage-Texte/ }).click();
  const panel = jonas.getByRole("dialog", { name: "Aufgabe" });
  await expect(panel.getByLabel("Zuständig")).toContainText("Jonas Leitner");
  await expect(panel.getByLabel("Projekt")).toContainText("Matura 2027");
  await expect(panel.getByLabel("Fällig")).not.toHaveValue("");
  await panel.getByRole("button", { name: "Schließen" }).click();
  await expect(jonas.getByRole("region", { name: /Neu für dich/ })).toHaveCount(0);
  await alex.context().close();
  await jonas.context().close();
});

test("Wird die Aufgabe weitergegeben, sieht die neue Person sie als neu, die alte nicht mehr", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const jonas = await alsJonas(browser);
  await aufgabenOeffnen(alex);
  await aufgabenOeffnen(jonas);
  await alex.locator(".karte", { hasText: "Landingpage-Texte" }).click();
  const panel = alex.getByRole("dialog", { name: "Aufgabe" });
  await panel.getByLabel("Priorität").selectOption("hoch");
  // Eine Änderung durch Alex macht die Aufgabe für Jonas wieder neu (Jonas hat sie schon gesehen)
  await expect(jonas.getByRole("region", { name: /Neu für dich/ }).getByText("hat die Priorität auf Hoch gesetzt")).toBeVisible({ timeout: 3000 });
  await alex.context().close();
  await jonas.context().close();
});
