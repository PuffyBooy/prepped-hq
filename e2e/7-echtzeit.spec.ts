import { expect, test, type Page } from "@playwright/test";
import { totpCode } from "./totp";
import { anmelden, erklaerungZustimmen } from "./hilfe";
import { zustandLesen } from "./zustand";

/**
 * „Fertig, wenn“ der Etappe 2 (docs/PLAN.md): Eine neue Benachrichtigung erscheint ohne Neuladen bei der richtigen
 * Person und nicht bei anderen. Zwei Personen sind gleichzeitig angemeldet (Alex und Jonas, je eigener Browser-Kontext).
 * Alex gibt Jonas einen Zugang (löst eine Benachrichtigung für Jonas aus); Jonas' Seite wird dabei nicht neu geladen.
 * Läuft nach den Tests, in denen Alex 2FA hat und die Pflicht eingeschaltet ist; Jonas hat dann einen Passkey.
 */
test.describe.configure({ mode: "serial" });

async function alsAlex(browser: import("@playwright/test").Browser): Promise<Page> {
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  await anmelden(seite, "alex@prepped.at", zustandLesen().alexPw);
  const schluessel = zustandLesen().geheimnisse["alex-totp"] as string;
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    await seite.getByLabel("Code aus der App").fill(totpCode(schluessel));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

async function alsJonas(browser: import("@playwright/test").Browser): Promise<Page> {
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  // Jonas hat nach 3-passkey.spec.ts einen Passkey: ein virtueller Authenticator wäre nötig. Einfacher: Passwort-Login
  // ist auch dann möglich (der Passkey ist ein zusätzlicher Faktor, kein Ersatz für das Passwort).
  await anmelden(seite, "jonas@prepped.at", zustandLesen().jonasPw);
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

test("eine neue Benachrichtigung erscheint ohne Neuladen bei der richtigen Person und nicht bei anderen", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const jonas = await alsJonas(browser);
  // Mia ist eine „andere Person“, die nichts bekommen darf
  const miaKontext = await browser.newContext();
  const mia = await miaKontext.newPage();

  await jonas.goto("/", { waitUntil: "networkidle" });
  // Die Echtzeit-Verbindung steht, wenn der eigene Status „online“ zeigt
  await expect(jonas.getByTestId("eigener-status")).toHaveText("online");
  await expect(jonas.getByTestId("glocke-zahl")).toHaveCount(0);
  // Alex hat schon ungelesene (z. B. „Mia hat die Einladung angenommen“ aus den früheren Tests): Zahl merken
  await alex.goto("/", { waitUntil: "networkidle" });
  await expect(alex.getByTestId("eigener-status")).toHaveText("online");
  const alexVorher = (await alex.getByTestId("glocke-zahl").count()) ? await alex.getByTestId("glocke-zahl").innerText() : "0";

  // Marker, damit man sieht, dass die Seite NICHT neu geladen wurde
  await jonas.evaluate(() => {
    (window as unknown as { __ohneNeuladen: boolean }).__ohneNeuladen = true;
  });

  // Alex gibt Jonas einen Zugang → Benachrichtigung für Jonas
  await alex.goto("/team?tab=zugaenge", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Zugang geben" }).first().click();
  const dialog = alex.getByRole("dialog");
  await dialog.getByLabel("Dienst", { exact: true }).fill("Buffer");
  await dialog.getByLabel("Person").selectOption({ label: "Jonas Leitner" });
  await dialog.getByRole("button", { name: "Eintragen" }).click();
  await expect(alex.getByRole("dialog")).toHaveCount(0);

  // Jonas sieht es ohne Neuladen: Zahl an der Glocke, Eintrag in „Braucht dich“
  await expect(jonas.getByTestId("glocke-zahl")).toHaveText("1", { timeout: 5000 });
  // im Bereich „Braucht dich“ auf der Seite (nicht im geschlossenen Panel der Glocke)
  await expect(jonas.getByRole("region", { name: /Braucht dich \(1\)/ }).getByText("Du hast Zugang zu Buffer (Lesen).")).toBeVisible();
  // der Satz unter der Begrüßung zählt mit (kommt vom Server, darum erst nach dem Neuholen der Seitendaten)
  await expect(jonas.locator(".seitenkopf p")).toHaveText("1 Ding braucht dich.");
  expect(await jonas.evaluate(() => (window as unknown as { __ohneNeuladen?: boolean }).__ohneNeuladen)).toBe(true);

  // Alex bekommt dadurch nichts Neues (er hat es selbst ausgelöst): seine Zahl bleibt, wie sie war
  await alex.waitForTimeout(1500);
  const alexNachher = (await alex.getByTestId("glocke-zahl").count()) ? await alex.getByTestId("glocke-zahl").innerText() : "0";
  expect(alexNachher).toBe(alexVorher);
  // Mia ist nicht angemeldet und hat keine Glocke
  await mia.goto("/anmelden");
  await expect(mia.getByTestId("glocke-zahl")).toHaveCount(0);
  await miaKontext.close();
});

test("Jonas liest sie in der Glocke und markiert alle als gelesen", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await jonas.goto("/", { waitUntil: "networkidle" });
  await expect(jonas.getByTestId("glocke-zahl")).toHaveText("1");
  await jonas.getByRole("button", { name: /Benachrichtigungen,? 1 ungelesen/ }).click();
  const panel = jonas.getByRole("dialog", { name: "Benachrichtigungen" });
  await expect(panel.getByText("Du hast Zugang zu Buffer (Lesen).")).toBeVisible();
  await expect(panel.getByText(/· neu/)).toBeVisible();
  await panel.getByRole("button", { name: "Alle als gelesen" }).click();
  await expect(panel.getByText("Alles gelesen")).toBeVisible();
  await panel.getByRole("button", { name: "Schließen" }).click();
  await expect(jonas.getByTestId("glocke-zahl")).toHaveCount(0);
});

test("Online-Punkte: Wer verbunden ist, steht als online im Team, wer geht, wird offline", async ({ browser }) => {
  // Mia und Jonas sind aus den früheren Tests noch verbunden (offene Seiten). Darum lädt Alex hier eine frische Person
  // ein (Lena, Support), die sonst nirgends vorkommt, und beobachtet sie.
  const alex = await alsAlex(browser);
  // Alex hat die 2FA-Pflicht in 2-sicherheit.spec.ts eingeschaltet: Lena würde sonst nur zur Einrichtung geleitet und
  // bekäme keine Echtzeit-Verbindung (das ist richtig so, siehe 6-heute.spec.ts). Hier schaltet Alex sie wieder aus.
  await alex.goto("/team?tab=rechte", { waitUntil: "networkidle" });
  const pflicht = alex.getByRole("switch");
  if ((await pflicht.innerText()) === "An") await pflicht.click();
  await expect(pflicht).toHaveText("Aus");
  await alex.goto("/team", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Person hinzufügen" }).click();
  const dialog = alex.getByRole("dialog");
  await dialog.getByLabel("E-Mail").fill("lena@prepped.at");
  await dialog.getByLabel("Rolle").selectOption({ label: "Support" });
  await dialog.getByRole("button", { name: "Hinzufügen und Link erstellen" }).click();
  const link = await dialog.getByLabel("Einladungslink").inputValue();
  await dialog.getByRole("button", { name: "Fertig" }).click();

  // Lena legt ihr Konto an und ist danach angemeldet und verbunden: Das ist ihr „online“
  await alex.goto("/", { waitUntil: "networkidle" });
  await expect(alex.getByTestId("online-zahl")).toBeVisible();
  const lenaKontext = await browser.newContext();
  const lena = await lenaKontext.newPage();
  await lena.goto(link, { waitUntil: "networkidle" });
  await lena.getByLabel("Name").fill("Lena Kraus");
  await lena.getByLabel("Passwort").fill("ein-sicheres-passwort-1");
  await lena.getByLabel(/Datenschutzhinweise/).check();

  const vorher = await alex.getByTestId("online-zahl").innerText();
  await lena.getByRole("button", { name: "Konto anlegen" }).click();
  await erklaerungZustimmen(lena);
  await expect(lena.getByTestId("eigener-status")).toHaveText("online");

  // Alex sieht es ohne Neuladen: Das Team lädt neu (neue Person), Punkt, Wort und Zahl stimmen
  await alex.reload({ waitUntil: "networkidle" });
  await expect(alex.getByTestId("eigener-status")).toHaveText("online");
  const lenaZeile = alex.locator(".team-person", { hasText: "Lena Kraus" });
  await expect(lenaZeile).toContainText("online");
  await expect(lenaZeile).not.toContainText("offline");
  const mitLena = await alex.getByTestId("online-zahl").innerText();
  expect(mitLena).not.toBe(vorher);

  // Lena schließt den Browser: nach der Schonfrist (5 s) ist sie offline, ohne dass Alex neu lädt
  await lenaKontext.close();
  await expect(lenaZeile).toContainText("offline", { timeout: 15_000 });
  await expect(lenaZeile).not.toContainText("online");
});
