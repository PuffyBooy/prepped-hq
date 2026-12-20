import { expect, test, type Browser } from "@playwright/test";
import { anmelden } from "./hilfe";
import { zustandLesen } from "./zustand";

/**
 * „Fertig, wenn“ der Etappe 2 (docs/PLAN.md): Heute lädt in unter 1 s, ⌘K findet „mia“ und „team“, eine neue
 * Benachrichtigung erscheint ohne Neuladen bei der richtigen Person und nicht bei anderen.
 * Läuft nach den Tests der Etappe 1: Dort sind Mia (Social Media, Passwort geändert) und Sarah (Extern) angelegt.
 * Alex hat dort 2FA bekommen; darum legt dieser Test eigene Konten an (Hilfe unten) und nutzt Jonas.
 */
test.describe.configure({ mode: "serial" });

async function neuerKontext(browser: Browser) {
  const kontext = await browser.newContext();
  return { kontext, seite: await kontext.newPage() };
}

test("Heute lädt in unter 1 Sekunde (am Server gemessen, ohne Browser-Start)", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  // Jonas hat in 3-passkey.spec.ts einen Passkey, das Passwort-Login geht trotzdem
  const zeiten: number[] = [];
  for (let i = 0; i < 5; i++) {
    const start = Date.now();
    const antwort = await seite.request.get("/", { maxRedirects: 0 });
    zeiten.push(Date.now() - start);
    expect(antwort.status()).toBe(200);
  }
  const sortiert = [...zeiten].sort((a, b) => a - b);
  const mittel = sortiert[Math.floor(sortiert.length / 2)] as number;
  test.info().annotations.push({ type: "Zeiten (ms)", description: zeiten.join(", ") });
  expect(mittel, `Zeiten: ${zeiten.join(", ")} ms`).toBeLessThan(1000);
  await expect(seite.getByRole("heading", { level: 1 })).toContainText(/Guten (Morgen|Tag|Abend)|Gute Nacht/);
  await kontext.close();
});

test("Heute zeigt „Braucht dich“, Team und die Kennzahlen-Leiste", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite.getByRole("heading", { name: /Braucht dich/ })).toBeVisible();
  await expect(seite.getByRole("heading", { name: "Team", exact: true })).toBeVisible();
  // Aufgaben gibt es seit Etappe 4: Jonas hat heute nichts fällig und sieht den ehrlichen Leerzustand
  await expect(seite.getByRole("heading", { name: "Meine Aufgaben heute" })).toBeVisible();
  await expect(seite.getByText("Heute ist nichts fällig. Nichts ist überfällig.")).toBeVisible();
  // Termine gibt es seit Etappe 5: Jonas hat heute keinen und sieht den Leerzustand
  await expect(seite.getByRole("heading", { name: "Heutige Termine" })).toBeVisible();
  await expect(seite.getByText("Heute stehen keine Termine an.")).toBeVisible();
  // Etappe 6: Die Kennzahlen-Leiste zeigt Summen aus (dem nachgebauten) Prepped; ohne Verbindung stünde dort ruhig „Prepped nicht verbunden“
  await expect(seite.getByRole("heading", { name: "Prepped gerade" })).toBeVisible();
  await expect(seite.getByText("Neue Registrierungen")).toBeVisible();
  await kontext.close();
});

test("⌘K findet „mia“ und „team“ (Strg+K genauso), Pfeiltasten und Enter springen", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  // Warten, bis die Seite hydriert ist (Echtzeit-Verbindung steht), sonst geht der Tastendruck ins Leere
  await expect(seite.getByTestId("eigener-status")).toHaveText("online");

  await seite.keyboard.press("Control+k");
  const palette = seite.getByRole("dialog", { name: "Suchen und springen" });
  await expect(palette).toBeVisible();

  await palette.getByRole("combobox").fill("mia");
  await expect(palette.getByRole("option", { name: /Mia Berger/ })).toBeVisible();
  await expect(palette.getByRole("option", { name: /Mia Berger/ })).toContainText("Social Media");
  // keine E-Mail-Adressen in der Suche
  await expect(palette).not.toContainText("@");

  // Jonas (Entwicklung) hat kein Recht auf Team & Zugänge: Die Seite taucht auch in der Suche nicht auf
  await palette.getByRole("combobox").fill("team");
  await expect(palette.getByText(/Nichts gefunden/)).toBeVisible();
  await expect(palette.getByRole("option", { name: /Team & Zugänge/ })).toHaveCount(0);
  await palette.getByRole("combobox").fill("zzzzzz");
  await expect(palette.getByText(/Nichts gefunden/)).toBeVisible();

  // Escape schließt mit EINEM Druck (auch wenn Text im Feld steht)
  await palette.getByRole("combobox").fill("irgendwas");
  await seite.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await seite.keyboard.press("Control+k");
  await expect(palette).toBeVisible();
  await expect(palette.getByRole("combobox")).toHaveValue("");

  // Pfeiltaste + Enter: „kalender“ → Seite
  await palette.getByRole("combobox").fill("kalender");
  await expect(palette.getByRole("option", { name: /Kalender/ })).toBeVisible();
  await seite.keyboard.press("Enter");
  await expect(seite).toHaveURL(/\/kalender$/);
  await kontext.close();
});

test("⌘K findet „team“ für Alex (Owner) und springt dorthin", async ({ browser }) => {
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "alex@prepped.at", zustandLesen().alexPw);
  // Alex hat in 2-sicherheit.spec.ts 2FA eingerichtet; ohne gemerkten Schlüssel geht der Code-Schritt nicht.
  // Darum fragen wir die Suche direkt (Sitzung nach dem Code-Schritt) nur, wenn er schon drin ist.
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    const { totpCode } = await import("./totp");
    const schluessel = zustandLesen().geheimnisse["alex-totp"];
    test.skip(!schluessel, "Alex' 2FA-Schlüssel ist nicht gemerkt");
    await seite.getByLabel("Code aus der App").fill(totpCode(schluessel as string));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  // Warten, bis die Echtzeit-Verbindung steht: Dann ist die Seite im Browser „lebendig“ (hydriert), und das
  // Tastenkürzel hört zu. Ein zu früher Tastendruck ginge ins Leere.
  await expect(seite.getByTestId("eigener-status")).toHaveText("online");
  // Auf dem Mac ist es ⌘ (Meta), nicht Strg
  await seite.keyboard.press("Meta+k");
  const palette = seite.getByRole("dialog", { name: "Suchen und springen" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill("team");
  await expect(palette.getByRole("option", { name: /Team & Zugänge/ })).toBeVisible();
  await seite.keyboard.press("Enter");
  await expect(seite).toHaveURL(/\/team$/);
  await kontext.close();
});

test("Suche, Echtzeit und Glocke sind bei offener 2FA-Pflicht gesperrt (Sarah hat noch keine 2FA)", async ({ browser }) => {
  // In dieser Testreihe hat Alex die 2FA-Pflicht eingeschaltet (2-sicherheit.spec.ts). Sarah hat noch keine 2FA:
  // Sie darf nur „Mein Konto“ sehen. Die Rechte-Filterung der Suche selbst steht in lib/suche.test.ts (mit Datenbank).
  const { kontext, seite } = await neuerKontext(browser);
  await anmelden(seite, "sarah@example.at", "ein-sicheres-passwort-1");
  await expect(seite).toHaveURL(/\/konto/);
  expect((await seite.request.get("/api/suche?q=team")).status()).toBe(403);
  expect((await seite.request.get("/api/echtzeit")).status()).toBe(403);
  // Auf der Einrichtungsseite gibt es weder Suche noch Glocke noch Menüpunkte
  await expect(seite.getByRole("button", { name: /Suchen/ })).toHaveCount(0);
  await expect(seite.getByRole("button", { name: /Benachrichtigungen/ })).toHaveCount(0);
  await expect(seite.getByRole("link", { name: "Social Media" })).toHaveCount(0);
  await kontext.close();
  // ohne Anmeldung gibt es nichts
  const ohne = await browser.newContext();
  expect((await ohne.request.get("/api/suche?q=mia")).status()).toBe(401);
  expect((await ohne.request.get("/api/echtzeit")).status()).toBe(401);
  await ohne.close();
});
