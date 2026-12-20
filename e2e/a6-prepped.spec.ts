import { expect, test, type Browser, type Page } from "@playwright/test";
import { alsAlex, alsJonas, alsLena } from "./chat-hilfe";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Etappe 6, HQ-Seite (docs/PLAN.md): Zahlen, Server & Status, Prepped-Nutzer und die Kennzahlen in Heute laufen gegen das NACHGEBAUTE
 * Prepped (scripts/prepped-mock.ts, erfundene Daten). Geprüft wird: Zahlen stehen da, Ausfall von Prepped wird ruhig gezeigt,
 * Support schickt einen Passwort-Link, nur Alex öffnet eine Notfall-Einsicht (mit Grund), und Social Media (Mia) sieht keine einzige Konto-Zeile.
 * Gegen ein echtes Prepped ist hier nichts getestet.
 */
test.describe.configure({ mode: "serial" });

const MOCK = `http://127.0.0.1:${process.env.PREPPED_MOCK_PORT ?? 3021}`;
const steuern = (modus: "an" | "aus") => fetch(`${MOCK}/__steuerung`, { method: "POST", body: JSON.stringify({ modus }) });

test.afterAll(async () => { await steuern("an"); });

async function alsMia(browser: Browser): Promise<Page> {
  // Mias Passwort wurde in 5-passwort-vergessen.spec.ts geändert; sie hat 2FA
  const seite = await (await browser.newContext()).newPage();
  await anmelden(seite, "mia@prepped.at", "ein-ganz-anderes-passwort-2");
  // Erst warten, bis entweder die 2FA-Frage oder das Menü da ist (ein sofortiges isVisible() verpasst die Frage bei langsamer Seite)
  await seite.getByRole("heading", { name: "Bestätigen" }).or(seite.getByRole("navigation", { name: "Hauptmenü" })).first().waitFor();
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    await seite.getByLabel("Code aus der App").fill(totpCode(zustandLesen().geheimnisse["mia-totp"] as string));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

test("Alex sieht die Zahlen aus Prepped: North Star, KI-Budget, Technik, Finanzen", async ({ browser }) => {
  await steuern("an");
  const alex = await alsAlex(browser);
  await alex.goto("/zahlen", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { level: 1, name: "Zahlen" })).toBeVisible();
  await expect(alex.getByRole("heading", { name: /North Star/ })).toBeVisible();
  await expect(alex.getByText("212", { exact: true }).first()).toBeVisible();
  await expect(alex.getByText(/Nur Summen, nie Personen/)).toBeVisible();

  await alex.getByRole("tab", { name: "KI-Kosten" }).click();
  await expect(alex.getByRole("progressbar", { name: "Budget verbraucht" })).toBeVisible();
  await expect(alex.getByText(/38,20 €/).first()).toBeVisible();
  await expect(alex.getByRole("cell", { name: "Erklärung", exact: true })).toBeVisible();

  await alex.getByRole("tab", { name: "Technik" }).click();
  await expect(alex.getByText("Sentry nicht verbunden")).toBeVisible();

  await alex.getByRole("tab", { name: "Finanzen" }).click();
  await expect(alex.getByText("Bezahlen ist aus")).toBeVisible();
  await expect(alex.getByRole("cell", { name: "120,50 €" })).toBeVisible();
  await alex.context().close();
});

test("Alex ändert das Wochenbudget: Überschreitung wird sichtbar und steht im Protokoll", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/zahlen?tab=ki", { waitUntil: "networkidle" });
  await alex.getByLabel("Budget pro Woche (€)").fill("30");
  await alex.getByRole("button", { name: "Speichern" }).first().click();
  await expect(alex.getByText("überschritten")).toBeVisible();
  await alex.goto("/team?tab=protokoll", { waitUntil: "networkidle" });
  await expect(alex.getByText("KI-Wochenbudget geändert")).toBeVisible();
  await alex.goto("/zahlen?tab=ki", { waitUntil: "networkidle" });
  await alex.getByLabel("Budget pro Woche (€)").fill("60");
  await alex.getByRole("button", { name: "Speichern" }).first().click();
  await expect(alex.getByText("im Rahmen")).toBeVisible();
  await alex.context().close();
});

test("Heute zeigt die Kennzahlen; fällt Prepped aus, steht ruhig der letzte Stand mit Hinweis da", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/", { waitUntil: "networkidle" });
  const leiste = alex.getByRole("region", { name: "Prepped gerade" });
  await expect(leiste).toContainText("Neue Registrierungen");
  await expect(leiste).toContainText("Aktiv heute");
  await expect(leiste).toContainText("340");

  await alex.goto("/zahlen", { waitUntil: "networkidle" });
  await steuern("aus");
  await alex.getByRole("button", { name: "Aktualisieren" }).click();
  await expect(alex.getByText(/Prepped nicht erreichbar, letzter Stand/)).toBeVisible();
  await expect(alex.getByText("212", { exact: true }).first()).toBeVisible();
  await steuern("an");
  await alex.context().close();
});

test("Server & Status: Jonas (Entwicklung) sieht ihn, Lena (Support) nicht", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await jonas.goto("/server", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("heading", { level: 1, name: "Server & Status" })).toBeVisible();
  await expect(jonas.getByRole("heading", { name: "Installationen" })).toBeVisible();
  await expect(jonas.getByText("prepped.at", { exact: true }).first()).toBeVisible();
  await expect(jonas.getByRole("heading", { name: "Docker-Container" })).toBeVisible();
  await expect(jonas.getByRole("link", { name: /Im Prepped-Admin öffnen/ })).toBeVisible();
  await jonas.context().close();

  const lena = await alsLena(browser);
  expect((await lena.goto("/server"))?.status()).toBe(403);
  await lena.context().close();
});

test("Prepped-Nutzer: Lena (Support) findet ein Konto und schickt den Passwort-Link, sperren kann sie nicht", async ({ browser }) => {
  const lena = await alsLena(browser);
  await lena.goto("/nutzer", { waitUntil: "networkidle" });
  await expect(lena.getByRole("heading", { level: 1, name: "Prepped-Nutzer" })).toBeVisible();
  await expect(lena.getByText("Lernseiten, Tutor-Chats und Uploads sind hier nie sichtbar.")).toBeVisible();
  await lena.getByRole("button", { name: /lernfuchs/ }).click();
  const panel = lena.getByRole("dialog", { name: "Konto #2481" });
  await expect(panel.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
  await expect(panel.getByText("Muster-Gymnasium (AHS)")).toBeVisible();
  await expect(panel.getByText("Lernseiten, Tutor-Chats und Uploads sind hier gesperrt.", { exact: false })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Konto sperren" })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Notfall-Einsicht anfragen" })).toHaveCount(0);

  await panel.getByRole("button", { name: "Passwort-Link schicken" }).click();
  await expect(panel.getByText(/Passwort-Link schicken. für #2481/)).toBeVisible();
  await panel.getByRole("button", { name: "Bestätigen" }).click();
  await expect(panel.getByText("Der Passwort-Link ist unterwegs.")).toBeVisible();
  await expect(panel.getByText(/Passwort-Link schicken \(Lena Kraus\)/)).toBeVisible();

  // Unter 14: keine Nutzungsdaten
  await lena.keyboard.press("Escape");
  await lena.getByRole("button", { name: /kleinerfuchs/ }).click();
  await expect(lena.getByRole("dialog", { name: "Konto #77" }).getByText("Nutzungsdaten zeigt das HQ bei Konten unter 14 nicht.")).toBeVisible();
  await lena.context().close();
});

test("Datenschutz-Anfragen zeigen die 30-Tage-Frist", async ({ browser }) => {
  const lena = await alsLena(browser);
  await lena.goto("/nutzer?tab=datenschutz", { waitUntil: "networkidle" });
  await expect(lena.getByRole("heading", { name: "Datenschutz-Anfragen" })).toBeVisible();
  await expect(lena.getByText("Frist: 30 Tage ab Eingang")).toBeVisible();
  await expect(lena.getByRole("row", { name: /Auskunft/ })).toBeVisible();
  await lena.context().close();
});

test("Notfall-Einsicht: nur Alex, nur mit Grund, befristet, und sie lässt sich beenden", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/nutzer", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: /lernfuchs/ }).click();
  const panel = alex.getByRole("dialog", { name: "Konto #2481" });
  await panel.getByRole("button", { name: "Notfall-Einsicht anfragen" }).click();
  const knopf = panel.getByRole("button", { name: "Einsicht öffnen" });
  await expect(knopf).toBeDisabled();
  await panel.getByLabel(/Grund/).fill("Meldung über Gefährdung, Verdacht auf Grooming");
  await expect(knopf).toBeDisabled();
  await panel.getByLabel(/Ich bestätige/).check();
  await knopf.click();
  await expect(panel.getByText("Einsicht aktiv")).toBeVisible();
  await expect(panel.getByRole("link", { name: /Im Prepped-Admin ansehen/ })).toHaveAttribute("href", "/admin/einsicht/e-1");
  await panel.getByRole("button", { name: "Einsicht jetzt beenden" }).click();
  await expect(panel.getByText("Einsicht aktiv")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Notfall-Einsicht anfragen" })).toBeVisible();

  await alex.goto("/team?tab=protokoll", { waitUntil: "networkidle" });
  await expect(alex.getByText("Notfall-Einsicht geöffnet")).toBeVisible();
  await expect(alex.getByText("Notfall-Einsicht beendet")).toBeVisible();
  await alex.context().close();
});

test("Social Media (Mia) sieht keine einzige Konto-Zeile, aber die Zahlen (nur Summen)", async ({ browser }) => {
  const mia = await alsMia(browser);
  const antwort = await mia.goto("/nutzer");
  expect(antwort?.status()).toBe(403);
  await expect(mia.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  await expect(mia.locator("body")).not.toContainText("lernfuchs");
  await expect(mia.getByRole("link", { name: "Prepped-Nutzer" })).toHaveCount(0);

  expect((await mia.goto("/zahlen"))?.status()).toBe(200);
  await expect(mia.getByRole("heading", { level: 1, name: "Zahlen" })).toBeVisible();
  await expect(mia.locator("body")).not.toContainText("lernfuchs");
  // keine Grenzen ändern
  await mia.getByRole("tab", { name: "KI-Kosten" }).click();
  await expect(mia.getByLabel("Budget pro Woche (€)")).toHaveCount(0);
  expect((await mia.goto("/server"))?.status()).toBe(403);
  await mia.context().close();
});
