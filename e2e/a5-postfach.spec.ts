import { expect, test } from "@playwright/test";
import { alsAlex, alsJonas, alsLena } from "./chat-hilfe";

/**
 * Etappe 7, Teil „Postfach“ (docs/PLAN.md): Der Eingang ist leer und sagt es in einem Satz, Alex sieht „Adressen & Signaturen“
 * mit ehrlichem Zustand der Anbindung (Stalwart und Brevo sind in diesem Aufbau NICHT verbunden) und kann den Assistenten
 * „Neue Adresse“ öffnen, Jonas (Entwicklung, nur Lesen) hat diesen Reiter nicht, Lena (Support) sieht den Eingang.
 * Echte Mails, Zustellung und Stalwart sind hier nicht getestet (Vitest mit Mock, siehe lib/integrationen/stalwart.test.ts).
 */
test.describe.configure({ mode: "serial" });

test("Alex sieht den leeren Eingang und die ehrliche Anbindung unter „Adressen & Signaturen“", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/postfach", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { level: 1, name: "Postfach" })).toBeVisible();
  await expect(alex.getByText("Noch keine Mail im Eingang.")).toBeVisible();
  await alex.getByRole("tab", { name: "Adressen & Signaturen" }).click();
  await expect(alex.getByText("Stalwart nicht verbunden")).toBeVisible();
  await expect(alex.getByText("Brevo-API nicht verbunden")).toBeVisible();
  await alex.getByRole("button", { name: "Neue Adresse" }).first().click();
  await expect(alex.getByRole("dialog", { name: "Neue Adresse" })).toBeVisible();
});

test("Jonas (nur Lesen) sieht den Eingang, aber nicht die Adressverwaltung", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await jonas.goto("/postfach", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("heading", { level: 1, name: "Postfach" })).toBeVisible();
  await expect(jonas.getByRole("tab", { name: "Adressen & Signaturen" })).toHaveCount(0);
});

test("Lena (Support) sieht den Eingang, aber nicht die Adressverwaltung", async ({ browser }) => {
  const lena = await alsLena(browser);
  await lena.goto("/postfach", { waitUntil: "networkidle" });
  await expect(lena.getByRole("heading", { level: 1, name: "Postfach" })).toBeVisible();
  await expect(lena.getByRole("tab", { name: "Adressen & Signaturen" })).toHaveCount(0);
});
