import { expect, test } from "@playwright/test";
import { alsAlex, alsJonas, chatOeffnen, schreiben } from "./chat-hilfe";

/**
 * „Fertig, wenn“ der Etappe 3 (docs/PLAN.md): Ein privater Kanal ist für Nicht-Mitglieder auch per URL nicht lesbar.
 * Alex legt „#founders“ privat an und lädt eine Datei hoch; Jonas (kein Mitglied) versucht es auf allen Wegen.
 */
test.describe.configure({ mode: "serial" });

let kanalId = "";
let dateiId = "";

test("Alex legt einen privaten Kanal an, schreibt und hängt eine Datei an", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await chatOeffnen(alex);
  await alex.getByRole("button", { name: "+ Kanal" }).click();
  const dialog = alex.getByRole("dialog", { name: "Neuer Kanal" });
  await dialog.getByLabel("Name").fill("Founders");
  await dialog.getByLabel(/Privat/).check();
  await dialog.getByRole("button", { name: "Kanal anlegen" }).click();
  await expect(alex.getByRole("heading", { name: "#founders", level: 2 })).toBeVisible();
  kanalId = new URL(alex.url()).searchParams.get("kanal") ?? "";
  expect(kanalId).toMatch(/^[0-9a-f-]{36}$/);
  await expect(alex.getByRole("navigation", { name: "Kanäle und Direktnachrichten" }).getByRole("button", { name: /^founders/ })).toContainText("privat");

  await alex.locator("input[type=file]").setInputFiles({ name: "finanzplan.txt", mimeType: "text/plain", buffer: Buffer.from("streng vertraulich") });
  await expect(alex.getByText("finanzplan.txt")).toBeVisible();
  const feld = alex.getByRole("textbox", { name: "Nachricht an #founders" });
  await feld.fill("Der Finanzplan für Jänner, nur für uns");
  await feld.press("Enter");
  const link = alex.locator(".nachricht", { hasText: "Finanzplan für Jänner" }).getByRole("link", { name: /finanzplan\.txt/ });
  await expect(link).toBeVisible();
  dateiId = ((await link.getAttribute("href")) ?? "").replace("/api/dateien/", "");
  expect(dateiId).toMatch(/^[0-9a-f-]{36}$/);

  // Mitglied Alex lädt die Datei herunter: gleicher Inhalt, als Download und nicht als Seite
  const antwort = await alex.request.get(`/api/dateien/${dateiId}`);
  expect(antwort.status()).toBe(200);
  expect(await antwort.text()).toBe("streng vertraulich");
  expect(antwort.headers()["content-disposition"]).toContain("attachment");
  expect(antwort.headers()["x-content-type-options"]).toBe("nosniff");
  await alex.context().close();
});

test("Jonas (kein Mitglied) sieht den Kanal nicht: nicht in der Liste, nicht per URL, nicht in „Alle Kanäle“, nicht in der Suche", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await chatOeffnen(jonas, `/chat?kanal=${kanalId}`);
  // Statt des fremden Kanals landet er in seinem eigenen Start-Kanal, und nichts verrät, dass es den anderen gibt
  await expect(jonas.getByRole("heading", { name: "#general", level: 2 })).toBeVisible();
  await expect(jonas.getByText("founders")).toHaveCount(0);
  await expect(jonas.getByText("Finanzplan")).toHaveCount(0);

  await jonas.getByRole("button", { name: "Alle Kanäle" }).click();
  const alle = jonas.getByRole("dialog", { name: /Alle Kanäle/ });
  await expect(alle.getByText("#general")).toBeVisible();
  await expect(alle.getByText("founders")).toHaveCount(0);
  await alle.getByRole("button", { name: "Schließen" }).click();

  await jonas.getByRole("button", { name: "Suche", exact: true }).click();
  const panel = jonas.getByRole("dialog", { name: "Suche und Gespeichertes" });
  await panel.getByRole("searchbox", { name: "Nachrichten durchsuchen" }).fill("Finanzplan");
  await expect(panel.getByText(/Nichts gefunden/)).toBeVisible();
  await jonas.context().close();
});

test("Jonas bekommt auch die Datei nicht (404), kann nicht in den Kanal hochladen (403) und ohne Anmeldung gibt es 401", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  const datei = await jonas.request.get(`/api/dateien/${dateiId}`);
  expect(datei.status()).toBe(404);
  expect(await datei.text()).not.toContain("vertraulich");

  const hoch = await jonas.request.post("/api/dateien", { multipart: { kanalId, datei: { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") } } });
  expect(hoch.status()).toBe(403);

  const ohne = await (await browser.newContext()).request.get(`/api/dateien/${dateiId}`, { maxRedirects: 0 });
  expect(ohne.status()).toBe(401);
  await jonas.context().close();
});

test("Alex fügt Jonas hinzu: jetzt sieht Jonas den Kanal, die Nachricht und bekommt die Datei", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await chatOeffnen(alex, `/chat?kanal=${kanalId}`);
  await alex.getByRole("button", { name: "Details" }).click();
  const details = alex.getByRole("dialog", { name: /Details: #founders/ });
  await details.getByLabel("Person hinzufügen").selectOption({ label: "Jonas Leitner (Entwicklung)" });
  await details.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(details.getByText("Jonas Leitner")).toBeVisible();

  const jonas = await alsJonas(browser);
  await chatOeffnen(jonas, `/chat?kanal=${kanalId}`);
  await expect(jonas.getByRole("heading", { name: "#founders", level: 2 })).toBeVisible();
  await expect(jonas.locator(".nachricht-text", { hasText: "Finanzplan für Jänner" })).toBeVisible();
  expect((await jonas.request.get(`/api/dateien/${dateiId}`)).status()).toBe(200);
  // und er bekam eine Benachrichtigung
  await jonas.getByRole("button", { name: /Benachrichtigungen,? \d+ ungelesen/ }).click();
  await expect(jonas.getByRole("dialog", { name: "Benachrichtigungen" }).getByText(/hat dich zu #founders hinzugefügt/)).toBeVisible();
  await schreiben(jonas, "#founders", "Danke, ich bin dabei.");
  await alex.context().close();
  await jonas.context().close();
});
