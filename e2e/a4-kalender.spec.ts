import { expect, test, type Page } from "@playwright/test";
import { alsAlex, alsJonas } from "./chat-hilfe";

/**
 * Etappe 5, Teil „Kalender“ (docs/PLAN.md): Klick in einen freien Slot legt einen Termin an, Notizen bleiben gespeichert und
 * werden zur Aufgabe, die Schulzeit warnt, die Jahresplanung führt in die Monate, Heute zeigt die Termine von heute, und „Meine“
 * sehen nur die Beteiligten. Google ist in diesem Aufbau NICHT eingerichtet: Die Seite sagt das ehrlich; der Abgleich selbst
 * ist in den Vitest-Tests mit einem Mock geprüft (lib/kalender/google.test.ts), nicht hier.
 */
test.describe.configure({ mode: "serial" });

/** Einen Termin über den Dialog „Neuer Termin“ anlegen (der Dialog ist schon offen) */
async function speichern(seite: Page, titel: string, ebene?: string) {
  const dialog = seite.getByRole("dialog", { name: "Neuer Termin" });
  await dialog.getByLabel("Titel").fill(titel);
  if (ebene) await dialog.getByLabel("Ebene").selectOption({ label: ebene });
  await dialog.getByRole("button", { name: "Termin speichern" }).click();
  await expect(seite.getByText("Termin gespeichert.")).toBeVisible();
}

test("Alex legt per Klick in einen freien Slot einen Termin an, notiert, macht eine Aufgabe daraus und löscht ihn", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { level: 1, name: "Kalender" })).toBeVisible();
  // Google ist hier nicht eingerichtet: ein sichtbarer, ruhiger Hinweis statt eines Fehlers
  await expect(alex.getByRole("note", { name: "Google Kalender" })).toContainText("Google nicht eingerichtet.");
  await expect(alex.getByRole("tab", { name: "Woche", selected: true })).toBeVisible();

  // Samstag 10:00: kein Schultag, also keine Warnung
  await alex.getByRole("button", { name: /^Neuer Termin am Sa, .* um 10:00$/ }).click();
  const dialog = alex.getByRole("dialog", { name: "Neuer Termin" });
  await expect(dialog.getByLabel("Start")).toHaveValue("10:00");
  await expect(dialog.getByText("in der Schule")).toHaveCount(0);
  await speichern(alex, "Test-Termin (Beispiel)");

  const block = alex.getByRole("button", { name: /Test-Termin \(Beispiel\)/ });
  await expect(block).toBeVisible();
  await block.click();
  const panel = alex.getByRole("dialog", { name: "Test-Termin (Beispiel)" });
  await panel.getByLabel("Meeting-Notizen").fill("- Flyer drucken\n- Newsletter prüfen");
  await panel.getByRole("button", { name: "Notiz speichern" }).click();
  await expect(panel.getByText("Notiz gespeichert.")).toBeVisible();
  await panel.getByRole("button", { name: "Aufgabe aus Notiz" }).click();
  await expect(panel.getByText(/PRE-\d+ angelegt/)).toBeVisible();
  await expect(panel.getByRole("link", { name: "In Aufgaben öffnen" })).toBeVisible();

  // Die Notiz bleibt gespeichert, auch nach dem Neuladen
  await alex.reload({ waitUntil: "networkidle" });
  await alex.getByRole("button", { name: /Test-Termin \(Beispiel\)/ }).click();
  await expect(alex.getByRole("dialog", { name: "Test-Termin (Beispiel)" }).getByLabel("Meeting-Notizen")).toHaveValue("- Flyer drucken\n- Newsletter prüfen");

  // Die Aufgabe steht in den Aufgaben
  await alex.goto("/aufgaben", { waitUntil: "networkidle" });
  await expect(alex.getByText("Flyer drucken").first()).toBeVisible();

  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: /Test-Termin \(Beispiel\)/ }).click();
  const panel2 = alex.getByRole("dialog", { name: "Test-Termin (Beispiel)" });
  await panel2.getByRole("button", { name: "Termin löschen" }).click();
  await panel2.getByRole("button", { name: "Wirklich löschen" }).click();
  await expect(alex.getByText("Termin gelöscht.")).toBeVisible();
  await expect(alex.getByRole("button", { name: /Test-Termin \(Beispiel\)/ })).toHaveCount(0);
  await alex.context().close();
});

test("Ein Termin in der Schulzeit warnt, aber lässt sich speichern", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await expect(alex.locator(".kal-schule").first()).toContainText("Alex: Schule");
  await alex.getByRole("button", { name: /^Neuer Termin am Mi, .* um 15:00$/ }).click();
  const dialog = alex.getByRole("dialog", { name: "Neuer Termin" });
  await expect(dialog.getByRole("status")).toContainText("Alex ist zu dieser Zeit in der Schule");
  // ohne Alex als Teilnehmer gibt es nichts zu warnen
  await dialog.getByLabel("Alex Hoebe").uncheck();
  await expect(dialog.getByText("in der Schule")).toHaveCount(0);
  await dialog.getByLabel("Alex Hoebe").check();
  await expect(dialog.getByRole("status")).toContainText("Speichern geht trotzdem");
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await alex.context().close();
});

test("Die Jahresplanung zeigt Quartale, ein Klick auf einen Monat öffnet die Monatsansicht", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await alex.getByRole("tab", { name: "Jahr" }).click();
  await expect(alex.getByRole("heading", { level: 2, name: /^Jahresplanung 20\d\d$/ })).toBeVisible();
  await expect(alex.getByRole("region", { name: /^Q1 20\d\d$/ })).toBeVisible();
  await expect(alex.getByRole("region", { name: /^Q4 20\d\d$/ })).toBeVisible();
  await alex.getByRole("button", { name: /^Jänner 20\d\d öffnen$/ }).click();
  await expect(alex.getByRole("tab", { name: "Monat", selected: true })).toBeVisible();
  await expect(alex.getByRole("heading", { level: 2, name: /^Jänner 20\d\d$/ })).toBeVisible();
  await expect(alex.getByRole("region", { name: "Monatsansicht" })).toBeVisible();
  // zurück in die Woche
  await alex.getByRole("tab", { name: "Woche" }).click();
  await alex.getByRole("button", { name: "Heute", exact: true }).click();
  await expect(alex.getByRole("region", { name: "Wochenansicht" })).toBeVisible();
  await alex.context().close();
});

test("Ein Termin von heute steht in Heute bei „Heutige Termine“", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Termin" }).click();
  await speichern(alex, "Heute-Termin (Beispiel)");
  await alex.goto("/", { waitUntil: "networkidle" });
  const karte = alex.getByRole("region", { name: "Heutige Termine" });
  await expect(karte).toContainText("Heute-Termin (Beispiel)");
  await expect(karte).toContainText("09:00–10:00");
  await alex.context().close();
});

test("„Meine“-Termine sehen nur die Beteiligten; Team-Termine sieht Jonas", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/kalender", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: /^Neuer Termin am Sa, .* um 12:00$/ }).click();
  await speichern(alex, "Team-Termin (Beispiel)", "Team-Termine");
  await alex.getByRole("button", { name: /^Neuer Termin am Sa, .* um 14:00$/ }).click();
  await speichern(alex, "Privat-Termin (Beispiel)", "Meine");
  await expect(alex.getByRole("button", { name: /Privat-Termin \(Beispiel\)/ })).toBeVisible();
  await alex.context().close();

  const jonas = await alsJonas(browser);
  await jonas.goto("/kalender", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("button", { name: /Team-Termin \(Beispiel\)/ })).toBeVisible();
  await expect(jonas.getByRole("button", { name: /Privat-Termin \(Beispiel\)/ })).toHaveCount(0);
  await jonas.context().close();
});
