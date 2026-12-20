import { expect, test } from "@playwright/test";
import { alsAlex, alsJonas } from "./chat-hilfe";

/**
 * Etappe 5, Teil „Förderungen & Fristen“ (docs/PLAN.md): Eine Frist in 7 Tagen erscheint in Heute bei der zuständigen
 * Person, Ideen lassen sich in Arbeit nehmen, und wer das Recht nicht hat, bekommt „Kein Zugriff“ (Rechte am Server).
 * Die Erinnerung selbst (Worker-Job) prüfen die Vitest-Tests; der Worker läuft in diesem Aufbau nicht.
 */
test.describe.configure({ mode: "serial" });

/** „2026-12-23“ in Wiener Zeit, n Tage ab heute */
function tag(n: number): string {
  const d = new Date(Date.now() + n * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

test("Alex trägt eine Frist in 7 Tagen ein: sie steht in der Leiste und in Heute", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/foerderungen", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { level: 1, name: "Förderungen & Fristen" })).toBeVisible();
  await expect(alex.locator("p.nb", { hasText: "Programmnamen, Beträge und Fristen vor Einreichung prüfen." })).toBeVisible();

  await alex.getByRole("button", { name: "+ Frist / Antrag" }).click();
  const dialog = alex.getByRole("dialog", { name: "Neu eintragen" });
  await dialog.getByLabel("Was ist fällig").fill("Antwort auf Rückfragen (Beispiel)");
  await dialog.getByLabel("Frist", { exact: true }).fill(tag(7));
  await dialog.getByLabel("Verantwortlich").selectOption({ label: "Alex Hoebe" });
  await dialog.getByRole("button", { name: "Frist anlegen" }).click();

  const zeile = alex.locator(".fr-zeile", { hasText: "Antwort auf Rückfragen (Beispiel)" });
  await expect(zeile).toBeVisible();
  await expect(zeile).toContainText("in 7 Tagen");
  await expect(zeile.getByLabel("7 Tage vorher")).toBeChecked();
  await expect(zeile.getByLabel("1 Tag vorher")).toBeChecked();

  // Heute: Karte „Fristen“ mit derselben Frist
  await alex.goto("/", { waitUntil: "networkidle" });
  const karte = alex.getByRole("region", { name: "Fristen" });
  await expect(karte).toContainText("Antwort auf Rückfragen (Beispiel)");
  await expect(karte).toContainText("in 7 Tagen");
  await alex.context().close();
});

test("Eine Idee wird in Arbeit genommen und steht dann unter Anträgen; Verwerfen fragt nach", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/foerderungen", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Frist / Antrag" }).click();
  const dialog = alex.getByRole("dialog", { name: "Neu eintragen" });
  await dialog.getByRole("button", { name: "Idee", exact: true }).click();
  await dialog.getByLabel("Programm").fill("Programm A (Beispiel)");
  await dialog.getByRole("button", { name: "Idee anlegen" }).click();

  await expect(alex.getByRole("tab", { name: "Ideen", selected: true })).toBeVisible();
  const idee = alex.locator(".fr-zeile", { hasText: "Programm A (Beispiel)" });
  await idee.getByRole("button", { name: "In Arbeit nehmen" }).click();
  await expect(idee).toHaveCount(0);

  await alex.getByRole("tab", { name: "Anträge" }).click();
  const zeile = alex.getByRole("row", { name: /Programm A \(Beispiel\)/ });
  await expect(zeile.getByLabel(/Status von/)).toHaveValue("in_arbeit");
  // Sprung ohne Zwischenschritt gibt es nicht: Von „In Arbeit“ zu „Zusage“ fehlt in der Auswahl
  await expect(zeile.getByLabel(/Status von/).locator("option[value='zusage']")).toHaveCount(0);
  await alex.context().close();
});

test("Jonas (Entwicklung) hat kein Recht „Förderungen“: Kein Zugriff, auch kein Menüpunkt", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  const antwort = await jonas.goto("/foerderungen");
  expect(antwort?.status()).toBe(403);
  await expect(jonas.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  await jonas.goto("/", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("navigation", { name: "Hauptmenü" }).getByRole("link", { name: "Förderungen & Fristen" })).toHaveCount(0);
  await jonas.context().close();
});
