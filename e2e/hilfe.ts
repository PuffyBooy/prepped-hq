import { expect, type Page } from "@playwright/test";

/**
 * Hilfen für die Browser-Tests. Konten, Mails und Passwörter sind erfunden (Team aus entwurf/BRIEF.md) und
 * stehen NICHT in dieser Datei: Die Tests legen sie selbst an (e2e/vorbereiten.ts) und geben Passwörter nur im Speicher weiter.
 */

export async function anmelden(seite: Page, mail: string, passwort: string) {
  // Warten, bis die Seite im Browser „lebt“ (Hydration), sonst geht ein zu früher Klick ins Leere
  await seite.goto("/anmelden", { waitUntil: "networkidle" });
  await seite.getByLabel("E-Mail").fill(mail);
  await seite.getByLabel("Passwort", { exact: true }).fill(passwort);
  await seite.getByRole("button", { name: "Anmelden", exact: true }).click();
  // Entweder drin (Menü), im 2FA-Schritt oder mit Fehlermeldung des Formulars: so scheitert ein Test mit dem echten Grund.
  // Nicht getByRole("alert"): Next.js hat selbst ein unsichtbares Element mit dieser Rolle (Route-Ansager).
  await expect(
    seite
      .getByRole("navigation", { name: "Hauptmenü" })
      .or(seite.getByRole("heading", { name: "Bestätigen" }))
      .or(seite.locator(".meldung.fehler-meldung")),
  ).toBeVisible();
}

/** Auf der Zustimmungsseite (Mitarbeitererklärung): Häkchen setzen und „Weiter“ */
export async function erklaerungZustimmen(seite: Page) {
  await expect(seite).toHaveURL(/\/erklaerung$/);
  await seite.getByLabel(/Ich stimme der/).check();
  await seite.getByRole("button", { name: "Weiter" }).click();
}

export async function angemeldetAlsDa(seite: Page) {
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
}

/** Alle Menüpunkte (Links und ausgegraute), die der Person im Menü gezeigt werden */
export async function menuePunkte(seite: Page): Promise<string[]> {
  // „Firma“ startet eingeklappt: erst alle eingeklappten Gruppen öffnen
  const zu = seite.locator('nav.menue .menue-gruppe-kopf[aria-expanded="false"]');
  while ((await zu.count()) > 0) await zu.first().click();
  const namen = await seite.locator("nav.menue ul li").allInnerTexts();
  return namen.map((n) => n.replace(/^[·\s]+/, "").trim()).filter(Boolean);
}
