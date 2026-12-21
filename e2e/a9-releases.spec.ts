import { expect, test, type Browser, type Page } from "@playwright/test";
import { alsAlex, alsJonas } from "./chat-hilfe";
import { anmelden, menuePunkte } from "./hilfe";
import { totpCode } from "./totp";
import { zustandLesen } from "./zustand";

/**
 * Etappe 10 (docs/PLAN.md): Releases und Wochenbericht. Geprüft werden die Rechte je Rolle (Jonas ändert Releases, Mia liest nur, Sarah
 * (Extern) kommt nicht hinein), der ruhige Hinweis ohne GitHub-Zugang, der Entwurf des Wochenberichts (Kommentar, Abschnitte ausblenden),
 * und dass nichts ohne Bestätigung nach außen geht (Mail ist in der CI nicht verbunden, #general erst nach „Posten“). In der CI gibt es
 * weder GITHUB_TOKEN noch BREVO_SMTP_*: Es wird nie etwas gesendet. Läuft nach a8-social.spec.ts im selben Zustand.
 */
test.describe.configure({ mode: "serial" });

async function alsMia(browser: Browser): Promise<Page> {
  const seite = await (await browser.newContext()).newPage();
  await anmelden(seite, "mia@prepped.at", "ein-ganz-anderes-passwort-2");
  if (await seite.getByRole("heading", { name: "Bestätigen" }).isVisible()) {
    await seite.getByLabel("Code aus der App").fill(totpCode(zustandLesen().geheimnisse["mia-totp"] as string));
    await seite.getByRole("button", { name: "Bestätigen", exact: true }).click();
  }
  await expect(seite.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  return seite;
}

test("Jonas sieht Releases mit ruhigem Hinweis, GitHub ist nicht verbunden", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  expect(await menuePunkte(jonas)).toEqual(expect.arrayContaining(["Releases", "Wochenbericht"]));
  await jonas.goto("/releases", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("heading", { name: "Releases", level: 1 })).toBeVisible();
  await expect(jonas.getByText(/GitHub ist noch nicht verbunden/).first()).toBeVisible();
  // Er darf prüfen, bekommt aber ohne Zugang nur eine ruhige Antwort, keinen Fehler
  await jonas.getByRole("button", { name: "Jetzt bei GitHub prüfen" }).click();
  await expect(jonas.getByRole("alert").filter({ hasText: "GitHub ist noch nicht verbunden" })).toBeVisible();
  await jonas.context().close();
});

test("Mia (Social Media) darf Releases nur lesen", async ({ browser }) => {
  const mia = await alsMia(browser);
  await mia.goto("/releases", { waitUntil: "networkidle" });
  await expect(mia.getByRole("heading", { name: "Releases", level: 1 })).toBeVisible();
  await expect(mia.getByRole("button", { name: "Jetzt bei GitHub prüfen" })).toHaveCount(0);
  await mia.context().close();
});

test("Sarah (Extern) kommt weder zu Releases noch zum Wochenbericht", async ({ browser }) => {
  const sarah = await (await browser.newContext()).newPage();
  await anmelden(sarah, "sarah@example.at", "ein-sicheres-passwort-1");
  await expect(sarah.getByRole("navigation", { name: "Hauptmenü" })).toBeVisible();
  expect(await menuePunkte(sarah)).not.toEqual(expect.arrayContaining(["Releases"]));
  for (const pfad of ["/releases", "/bericht"]) {
    await sarah.goto(pfad);
    await expect(sarah.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  }
  await sarah.context().close();
});

test("Alex erstellt den Wochenbericht-Entwurf, kommentiert, blendet einen Abschnitt aus und sendet nichts ohne Bestätigung", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/bericht", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { name: "Wochenbericht", level: 1 })).toBeVisible();
  await alex.getByRole("button", { name: "Entwurf jetzt erstellen" }).click();
  await expect(alex.getByRole("heading", { name: /^KW \d+ · / })).toBeVisible();
  await expect(alex.getByText("Automatisch erstellt von Prepped HQ. Keine Inhalte aus privaten Lernseiten, Tutor-Chats oder Uploads.")).toBeVisible();
  await expect(alex.getByRole("heading", { name: "Kurzfassung" })).toBeVisible();

  await alex.getByLabel("Kommentar", { exact: true }).fill("Danke an alle, starke Woche.");
  await alex.getByRole("button", { name: "Kommentar speichern" }).click();
  await expect(alex.getByText("Kommentar gespeichert.")).toBeVisible();

  await alex.getByRole("checkbox", { name: "im Bericht" }).nth(2).uncheck();
  await expect(alex.getByText("Abschnitt ausgeblendet.")).toBeVisible();
  await expect(alex.getByText(/Ausgeblendet\. Er steht nicht im Bericht/)).toBeVisible();

  // Mail: in der CI nicht verbunden, also nur der Hinweis und kein Senden
  await alex.getByRole("button", { name: "Per Mail an Team" }).click();
  const mail = alex.getByRole("dialog", { name: "Per Mail an das Team senden?" });
  await expect(mail.getByText(/Mail ist noch nicht verbunden/)).toBeVisible();
  await expect(mail.getByRole("button", { name: "Senden" })).toBeDisabled();
  await mail.getByRole("button", { name: "Abbrechen" }).click();

  // #general: erst die Vorschau, „Abbrechen“ sendet nichts, erst „Posten“
  await alex.getByRole("button", { name: "In #general posten" }).click();
  const chat = alex.getByRole("dialog", { name: "In #general posten?" });
  await expect(chat.getByText(/Wochenbericht KW \d+/)).toBeVisible();
  await chat.getByRole("button", { name: "Abbrechen" }).click();
  await expect(alex.getByRole("button", { name: "In #general posten" })).toBeEnabled();
  await alex.getByRole("button", { name: "In #general posten" }).click();
  await alex.getByRole("dialog", { name: "In #general posten?" }).getByRole("button", { name: "Posten" }).click();
  await expect(alex.getByText("In #general gepostet.")).toBeVisible();
  await expect(alex.getByRole("button", { name: "In #general gepostet" })).toBeDisabled();
  // Der Bericht ist jetzt gesendet und lässt sich nicht mehr ändern
  await expect(alex.getByLabel("Kommentar", { exact: true })).toHaveCount(0);
  await alex.context().close();
});

test("Jonas liest den Bericht, kann ihn aber nicht ändern oder senden", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await jonas.goto("/bericht", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("heading", { name: /^KW \d+ · / })).toBeVisible();
  for (const name of ["Per Mail an Team", "In #general posten", "Einstellungen", "Zahlen neu holen", "Als geprüft markieren"]) {
    await expect(jonas.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(jonas.getByRole("button", { name: "Als PDF / Drucken" })).toBeVisible();
  await jonas.context().close();
});
