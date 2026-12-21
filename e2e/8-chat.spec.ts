import { expect, test } from "@playwright/test";
import { alsAlex, alsJonas, chatOeffnen, schreiben } from "./chat-hilfe";

/**
 * „Fertig, wenn“ der Etappe 3 (docs/PLAN.md): Zwei Personen schreiben sich in Echtzeit (unter 1 s), Thread-Antworten
 * und Erwähnungen erzeugen Benachrichtigungen, die Suche findet Nachrichten. (Der private Kanal steht in 9-chat-privat.)
 * Alex und Jonas sind gleichzeitig angemeldet, je in einem eigenen Browser, beide in #general.
 */
test.describe.configure({ mode: "serial" });

test("zwei Personen schreiben sich in Echtzeit, unter 1 Sekunde und ohne Neuladen", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const jonas = await alsJonas(browser);
  await chatOeffnen(alex);
  await chatOeffnen(jonas);
  await expect(alex.getByRole("heading", { name: "#general", level: 2 })).toBeVisible();
  await jonas.evaluate(() => ((window as unknown as { __ohneNeuladen: boolean }).__ohneNeuladen = true));

  const text = "Guten Morgen aus dem Browser-Test";
  const start = Date.now();
  await schreiben(alex, "#general", text);
  await expect(jonas.locator(".nachricht-text", { hasText: text })).toBeVisible({ timeout: 1000 });
  const dauer = Date.now() - start;
  test.info().annotations.push({ type: "Dauer bis Jonas die Nachricht sieht (ms)", description: String(dauer) });
  expect(dauer).toBeLessThan(1000);
  expect(await jonas.evaluate(() => (window as unknown as { __ohneNeuladen?: boolean }).__ohneNeuladen)).toBe(true);

  // und zurück: Jonas antwortet, Alex sieht es ebenso
  await schreiben(jonas, "#general", "Hallo zurück");
  await expect(alex.locator(".nachricht-text", { hasText: "Hallo zurück" })).toBeVisible({ timeout: 1000 });
  // Beim Empfänger ist der Kanal im offenen Fenster gelesen: keine Ungelesen-Zahl an #general
  // (das „#“ vor dem Namen ist für Screenreader ausgeblendet, der Name der Schaltfläche beginnt mit „general“)
  await expect(alex.getByRole("navigation", { name: "Kanäle und Direktnachrichten" }).getByRole("button", { name: /^general/ })).not.toContainText(/\d/);
  await alex.context().close();
  await jonas.context().close();
});

test("eine Erwähnung mit @ und eine Thread-Antwort erzeugen Benachrichtigungen bei der richtigen Person", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const jonas = await alsJonas(browser);
  await chatOeffnen(alex);
  await chatOeffnen(jonas);

  await schreiben(alex, "#general", "@Jonas kannst du das Release prüfen?");
  await expect(jonas.getByTestId("glocke-zahl")).toBeVisible({ timeout: 3000 });
  await jonas.getByRole("button", { name: /Benachrichtigungen,? \d+ ungelesen/ }).click();
  const panel = jonas.getByRole("dialog", { name: "Benachrichtigungen" });
  await expect(panel.getByText("Alex Hoebe hat dich in #general erwähnt")).toBeVisible();
  await panel.getByRole("button", { name: "Alle als gelesen" }).click();
  await panel.getByRole("button", { name: "Schließen" }).click();

  // Thread: Jonas antwortet auf Alex' Nachricht, Alex bekommt „hat geantwortet“
  const nachricht = jonas.locator(".nachricht", { hasText: "Release prüfen" });
  await nachricht.getByRole("button", { name: /Mehr zur Nachricht/ }).click();
  await jonas.getByRole("menuitem", { name: "Im Thread antworten" }).click();
  const thread = jonas.getByRole("dialog", { name: "Thread" });
  await expect(thread).toBeVisible();
  const feld = thread.getByRole("textbox", { name: "Im Thread antworten …" });
  await feld.fill("Ja, läuft durch.");
  await feld.press("Enter");
  await expect(thread.locator(".nachricht-text", { hasText: "Ja, läuft durch." })).toBeVisible();

  await alex.getByRole("button", { name: /Benachrichtigungen/ }).click();
  const alexPanel = alex.getByRole("dialog", { name: "Benachrichtigungen" });
  await expect(alexPanel.getByText("Jonas Leitner hat in #general geantwortet")).toBeVisible({ timeout: 3000 });
  await alexPanel.getByRole("button", { name: "Schließen" }).click();
  // Der Zähler „1 Antwort“ steht an der Nachricht
  await expect(alex.locator(".nachricht", { hasText: "Release prüfen" }).getByRole("button", { name: "1 Antwort" })).toBeVisible();
  await alex.context().close();
  await jonas.context().close();
});

test("die Suche findet Nachrichten und springt zur Nachricht", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await chatOeffnen(alex);
  await schreiben(alex, "#general", "Die Quartalsplanung beginnt am Freitag");
  await expect(alex.locator(".nachricht-text", { hasText: "Quartalsplanung" })).toBeVisible();
  await alex.getByRole("button", { name: "Suche", exact: true }).click();
  const panel = alex.getByRole("dialog", { name: "Suche und Gespeichertes" });
  await panel.getByRole("searchbox", { name: "Nachrichten durchsuchen" }).fill("Quartalsplanung");
  const treffer = panel.getByRole("list", { name: "Treffer" }).getByRole("button");
  await expect(treffer).toHaveCount(1);
  await expect(treffer).toContainText("#general");
  await treffer.click();
  await expect(alex.locator(".nachricht[data-markiert='true']")).toContainText("Quartalsplanung");
  await alex.context().close();
});
