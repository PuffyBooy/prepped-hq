import { expect, test } from "@playwright/test";
import { alsAlex } from "./chat-hilfe";

/**
 * Etappe 13 (docs/PLAN.md): ⌘K findet Wissen-Seiten und Social-Posts, Posts lassen sich im Wochenplan per Tastatur und per Maus
 * verschieben, die Heute-Karte „Wochenbericht“ führt zu /bericht. Läuft nach a11 im selben Zustand; Buffer ist in der CI nicht verbunden.
 */
test.describe.configure({ mode: "serial" });

const TITEL = "E2E Verschieben Wochenplan";

/** Heute in Wien als ISO-Datum und Wochentag-Nummer (0 = Montag) */
function wienHeute() {
  const teile = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const tag = (new Date(`${teile}T12:00:00Z`).getUTCDay() + 6) % 7;
  return { datum: teile, tag };
}

test("Wochenplan: Post per Tastatur und per Maus auf anderen Kanal und Tag verschieben", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const { datum, tag } = wienHeute();
  await alex.goto("/social", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "+ Post" }).click();
  await alex.getByLabel("Titel").fill(TITEL);
  await alex.getByLabel("Datum").fill(datum);
  await alex.getByRole("checkbox", { name: "Instagram" }).check();
  await alex.getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(alex.getByText("Entwurf angelegt.").first()).toBeVisible();
  await alex.goto("/social", { waitUntil: "networkidle" });

  const reihe = (name: string) => alex.getByRole("row", { name: new RegExp(name) });
  const post = (name: string) => reihe(name).getByRole("button", { name: new RegExp(TITEL) });
  await expect(post("Instagram")).toBeVisible();

  // Tastatur: Leertaste greift, Pfeil nach unten wählt den nächsten Kanal, Leertaste setzt ab
  await post("Instagram").focus();
  await alex.keyboard.press("Space");
  await alex.keyboard.press("ArrowDown");
  await alex.keyboard.press("Space");
  await expect(alex.getByText("Verschoben.").first()).toBeVisible();
  await expect(post("TikTok")).toBeVisible();
  await expect(post("Instagram")).toHaveCount(0);

  // Maus: auf die Zelle des Nachbartags im selben Kanal ziehen
  const nachbar = tag < 6 ? tag + 1 : tag - 1;
  await post("TikTok").dragTo(reihe("TikTok").getByRole("cell").nth(nachbar));
  await expect(reihe("TikTok").getByRole("cell").nth(nachbar).getByRole("button", { name: new RegExp(TITEL) })).toBeVisible();

  // Escape bricht ab: nichts ändert sich
  const knopf = reihe("TikTok").getByRole("cell").nth(nachbar).getByRole("button", { name: new RegExp(TITEL) });
  await knopf.focus();
  await alex.keyboard.press("Space");
  await alex.keyboard.press("ArrowDown");
  await alex.keyboard.press("Escape");
  await alex.keyboard.press("Space");
  await expect(reihe("TikTok").getByRole("cell").nth(nachbar).getByRole("button", { name: new RegExp(TITEL) })).toBeVisible();
  await alex.context().close();
});

test("⌘K findet den Post (Wissen-Seiten prüft Vitest gegen die Datenbank)", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/", { waitUntil: "networkidle" });
  await expect(alex.getByTestId("eigener-status")).toHaveText("online");
  await alex.keyboard.press("Control+k");
  const palette = alex.getByRole("dialog", { name: "Suchen und springen" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill("Verschieben Wochenplan");
  await expect(palette.getByRole("option", { name: new RegExp(TITEL) }).first()).toBeVisible();
  await expect(palette.getByRole("option", { name: new RegExp(TITEL) }).first()).toContainText("Social-Post");
  await alex.keyboard.press("Enter");
  await expect(alex).toHaveURL(/\/social\?post=/);
  await alex.context().close();
});

test("Heute: Karte „Wochenbericht“ erscheint nur, wenn etwas ansteht, und führt zu /bericht", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/", { waitUntil: "networkidle" });
  const karte = alex.getByRole("region", { name: "Wochenbericht" });
  if (await karte.count() > 0) {
    await expect(karte).toContainText(/Der Bericht für KW \d+/);
    await karte.getByRole("link", { name: "Zum Bericht" }).click();
    await expect(alex).toHaveURL(/\/bericht/);
  } else {
    // leise, wenn nichts ansteht: keine Karte und kein Hinweis
    await expect(alex.getByRole("heading", { name: "Wochenbericht", level: 2 })).toHaveCount(0);
  }
  await alex.context().close();
});
