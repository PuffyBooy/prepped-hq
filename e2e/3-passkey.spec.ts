import { expect, test } from "@playwright/test";
import { anmelden } from "./hilfe";
import { zustandLesen } from "./zustand";

/**
 * Passkey (Fingerabdruck, Gesicht, Geräte-PIN) mit einem virtuellen Authenticator von Chrome (WebAuthn über CDP):
 * anlegen, damit anmelden, und er zählt als zweiter Faktor (erfüllt die 2FA-Pflicht). Läuft nach 2-sicherheit.spec.ts:
 * Dort hat der Owner die 2FA-Pflicht eingeschaltet, Jonas hat noch keinen zweiten Faktor.
 * Passkeys gehen nur in Chromium (CDP), darum läuft dieser Test nicht mit anderen Browsern.
 */
test.describe.configure({ mode: "serial" });

test("Jonas legt einen Passkey an: erfüllt die 2FA-Pflicht, und er kann sich damit anmelden", async ({ browser }) => {
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  const cdp = await kontext.newCDPSession(seite);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  // Mit Pflicht und ohne zweiten Faktor führt jede Seite zur Einrichtung
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite).toHaveURL(/\/konto/);
  await seite.goto("/chat");
  await expect(seite).toHaveURL(/\/konto\?pflicht=1/);

  await seite.getByLabel(/Name des Geräts/).fill("Test-Gerät");
  await seite.getByRole("button", { name: "Passkey anlegen" }).click();
  await expect(seite.getByText("Test-Gerät")).toBeVisible();

  // Jetzt ist die Pflicht erfüllt: Chat (Platzhalter) ist ohne Umweg erreichbar
  const antwort = await seite.goto("/chat");
  expect(antwort?.status()).toBe(200);
  await expect(seite).not.toHaveURL(/pflicht/);

  // Abmelden und mit dem Passkey anmelden (ohne Passwort)
  await seite.getByRole("button", { name: "Abmelden" }).click();
  await expect(seite).toHaveURL(/\/anmelden/);
  await seite.waitForLoadState("networkidle");
  await seite.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  await seite.goto("/konto");
  await expect(seite.getByText("Test-Gerät")).toBeVisible();
  await kontext.close();
});
