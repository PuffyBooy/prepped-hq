import { expect, test, type Page } from "@playwright/test";
import { alsAlex, chatOeffnen, schreiben } from "./chat-hilfe";

/**
 * „Fertig, wenn“ der Etappe 4 (docs/PLAN.md), Teil 1: Aus einer Chat-Nachricht entsteht mit einem Klick PRE-100 mit Link
 * zurück zur Nachricht, und Aufgaben lassen sich per Tastatur und per Maus verschieben (mit Rückgängig).
 * Teil 2 („Neu für dich“ bei zwei Personen) steht in a2-aufgaben-neu.spec.ts.
 */
test.describe.configure({ mode: "serial" });

async function aufgabenOeffnen(seite: Page) {
  await seite.goto("/aufgaben", { waitUntil: "networkidle" });
  await expect(seite.getByTestId("eigener-status")).toHaveText("online");
  await expect(seite.getByRole("group", { name: "Aufgaben-Board" })).toBeVisible();
}

const inSpalte = (seite: Page, spalte: string) => seite.locator(`[data-spalte='${spalte}']`).locator(".karte", { hasText: "Upload bricht" });

test("Mit einem Klick wird aus einer Chat-Nachricht PRE-100 mit Link zurück zur Nachricht", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await chatOeffnen(alex);
  await schreiben(alex, "#general", "@Jonas Upload bricht bei großen PDFs ab");
  const nachricht = alex.locator(".nachricht", { hasText: "Upload bricht bei großen PDFs ab" });
  await expect(nachricht).toBeVisible();
  await nachricht.getByRole("button", { name: /Mehr zur Nachricht/ }).click();
  await alex.getByRole("menuitem", { name: "Als Aufgabe" }).click();

  // Hinweis mit Nummer und der Chip „PRE-100 · Eingang“ an der Nachricht
  await expect(alex.getByRole("status").filter({ hasText: /PRE-\d+ angelegt/ })).toBeVisible();
  const chip = nachricht.getByRole("link", { name: /PRE-\d+ · Eingang/ });
  await expect(chip).toBeVisible();
  expect(await chip.innerText()).toContain("PRE-100");

  // Zweimal klicken legt nichts doppelt an
  await nachricht.getByRole("button", { name: /Mehr zur Nachricht/ }).click();
  await alex.getByRole("menuitem", { name: "Als Aufgabe" }).click();
  await expect(alex.getByRole("status").filter({ hasText: "Dazu gibt es schon PRE-100" })).toBeVisible();

  // Der Chip führt zur Aufgabe, deren Herkunft führt zurück zur Nachricht
  await chip.click();
  const panel = alex.getByRole("dialog", { name: "Aufgabe" });
  await expect(panel.getByLabel("Titel")).toHaveValue("Upload bricht bei großen PDFs ab");
  await expect(panel.getByText(/Herkunft: Nachricht in #general/)).toBeVisible();
  await panel.getByRole("link", { name: "zur Nachricht" }).click();
  await expect(alex).toHaveURL(/\/chat\?kanal=.*nachricht=/);
  await expect(alex.locator(".nachricht[data-markiert='true']")).toContainText("Upload bricht bei großen PDFs ab");
  await alex.context().close();
});

test("per Tastatur verschieben: Leertaste greift, Pfeil rechts, Leertaste setzt ab; Rückgängig und Escape", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await aufgabenOeffnen(alex);
  const karte = alex.locator(".karte", { hasText: "Upload bricht bei großen PDFs ab" });
  await expect(inSpalte(alex, "eingang")).toBeVisible();

  await karte.focus();
  await alex.keyboard.press("Space");
  await expect(karte).toHaveAttribute("aria-pressed", "true");
  await alex.keyboard.press("ArrowRight");
  await alex.keyboard.press("ArrowRight");
  await expect(alex.locator("[data-spalte='in_arbeit']")).toHaveAttribute("data-ziel", "true");
  await alex.keyboard.press("Space");
  await expect(inSpalte(alex, "in_arbeit")).toBeVisible();
  await expect(inSpalte(alex, "eingang")).toHaveCount(0);

  // Rückgängig nach der Änderung
  await expect(alex.getByRole("status").filter({ hasText: "PRE-100 → In Arbeit" })).toBeVisible();
  await alex.getByRole("button", { name: "Rückgängig" }).click();
  await expect(inSpalte(alex, "eingang")).toBeVisible();

  // Escape bricht das Greifen ab, nichts wird verschoben
  await karte.focus();
  await alex.keyboard.press("Space");
  await alex.keyboard.press("ArrowRight");
  await alex.keyboard.press("Escape");
  await expect(karte).toHaveAttribute("aria-pressed", "false");
  await expect(inSpalte(alex, "eingang")).toBeVisible();
  await alex.context().close();
});

test("per Maus in eine andere Spalte ziehen", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await aufgabenOeffnen(alex);
  await alex.locator(".karte", { hasText: "Upload bricht bei großen PDFs ab" }).dragTo(alex.locator("[data-spalte='geplant']"));
  await expect(inSpalte(alex, "geplant")).toBeVisible();
  await expect(alex.getByRole("status").filter({ hasText: "PRE-100 → Geplant" })).toBeVisible();
  await alex.context().close();
});
