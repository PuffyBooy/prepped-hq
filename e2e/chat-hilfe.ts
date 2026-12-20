import { expect, type Browser, type Page } from "@playwright/test";
import { anmelden } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Anmelden als die Testpersonen im Chat-Test. Zustand nach den früheren Tests: Alex hat 2FA (Code aus dem Schlüssel im
 * Zustand), Jonas hat einen Passkey (das Passwort geht trotzdem), Lena wurde in 7-echtzeit.spec.ts angelegt
 * (Support, Passwort unten). Die 2FA-Pflicht ist dort wieder ausgeschaltet worden.
 */
export const LENA_PW = "ein-sicheres-passwort-1";

async function neueSeite(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

export async function alsAlex(browser: Browser): Promise<Page> {
  const seite = await neueSeite(browser);
  await anmelden(seite, "alex@prepped.at", zustandLesen().alexPw);
  // Erst warten, bis entweder die 2FA-Frage oder das Menü da ist (ein sofortiges isVisible() verpasst die Frage bei langsamer Seite)
  await seite.getByRole("heading", { name: "Bestätigen" }).or(seite.getByRole("navigation", { name: "Hauptmenü" })).first().waitFor();
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    await seite.getByLabel("Code aus der App").fill(totpCode(zustandLesen().geheimnisse["alex-totp"] as string));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  try {
    await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  } catch (fehler) {
    // Hilfe für die Fehlersuche in der CI: wo sind wir gelandet?
    console.log("ANMELDEN-FEHLER url=", seite.url(), "text=", ((await seite.locator("body").innerText().catch(() => "")) || "").slice(0, 400).replace(/\s+/g, " "));
    throw fehler;
  }
  return seite;
}

export async function alsJonas(browser: Browser): Promise<Page> {
  const seite = await neueSeite(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

export async function alsLena(browser: Browser): Promise<Page> {
  const seite = await neueSeite(browser);
  await anmelden(seite, "lena@prepped.at", LENA_PW);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

/** Den Chat öffnen und warten, bis die Seite lebt (Echtzeit-Verbindung steht) */
export async function chatOeffnen(seite: Page, pfad = "/chat"): Promise<void> {
  await seite.goto(pfad, { waitUntil: "networkidle" });
  await expect(seite.getByTestId("eigener-status")).toHaveText("online");
  await expect(seite.getByRole("log", { name: "Nachrichten" })).toBeVisible();
}

/** Eine Nachricht in den Kanal schreiben, der gerade offen ist */
export async function schreiben(seite: Page, kanal: string, text: string): Promise<void> {
  const feld = seite.getByRole("textbox", { name: `Nachricht an ${kanal}` });
  await feld.fill(text);
  await feld.press("Enter");
}
