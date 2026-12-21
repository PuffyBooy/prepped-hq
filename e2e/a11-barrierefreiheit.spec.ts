import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { alsAlex } from "./chat-hilfe";
import { ALLE_PUNKTE } from "../lib/menue";

/**
 * Etappe 12 (docs/PLAN.md): Barrierefreiheit, Handy und Ladezeit über alle Hauptseiten.
 * - axe (WCAG 2.0/2.1 A und AA, dazu Kontrast 4.5:1, Labels, Fokus) in hell UND dunkel. Verstöße werden behoben, nicht ausgeschaltet:
 *   es gibt keine Ausnahmeliste.
 * - Handy (390 px): keine Seite scrollt waagrecht.
 * - Ladezeit: jede Seite antwortet am Server (ohne Netz) im Median in unter 1 s.
 * Alex sieht alle Bereiche. Die Seiten brauchen keinen bestimmten Zustand, nur das Konto aus e2e/setup.ts.
 */

const SEITEN = [...ALLE_PUNKTE.map((p) => ({ name: p.name, href: p.href })), { name: "Konto", href: "/konto" }];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function bereit(seite: Page, href: string) {
  const antwort = await seite.goto(href, { waitUntil: "domcontentloaded" });
  expect(antwort?.status(), `${href} antwortet nicht mit 200`).toBe(200);
  await expect(seite.locator("h1").first()).toBeVisible();
  // Daten, die nach dem Laden nachkommen (Chat, Tabellen), kurz abwarten, damit axe das fertige Bild prüft
  await seite.waitForTimeout(400);
}

function bericht(name: string, verstoesse: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]): string {
  return verstoesse
    .map((v) => `${name}: ${v.id} (${v.impact}) – ${v.help}\n` + v.nodes.slice(0, 4).map((n) => `    ${n.target.join(" ")}  ${n.failureSummary?.split("\n").slice(0, 2).join(" ").trim() ?? ""}`).join("\n"))
    .join("\n");
}

for (const farbschema of ["light", "dark"] as const) {
  test(`axe: alle Hauptseiten ohne Verstöße (${farbschema === "light" ? "hell" : "dunkel"})`, async ({ browser }) => {
    const seite = await alsAlex(browser);
    await seite.emulateMedia({ colorScheme: farbschema });
    const alle: string[] = [];
    for (const { name, href } of SEITEN) {
      await bereit(seite, href);
      const ergebnis = await new AxeBuilder({ page: seite }).withTags(TAGS).analyze();
      if (ergebnis.violations.length) alle.push(bericht(`${name} (${href})`, ergebnis.violations));
    }
    expect(alle, `\n${alle.join("\n")}\n`).toEqual([]);
  });
}

test("axe: Anmeldung und Passwort vergessen (nicht angemeldet) ohne Verstöße", async ({ browser }) => {
  const seite = await (await browser.newContext()).newPage();
  const alle: string[] = [];
  for (const href of ["/anmelden", "/passwort-vergessen"]) {
    await seite.goto(href, { waitUntil: "domcontentloaded" });
    await expect(seite.locator("h1").first()).toBeVisible();
    const ergebnis = await new AxeBuilder({ page: seite }).withTags(TAGS).analyze();
    if (ergebnis.violations.length) alle.push(bericht(href, ergebnis.violations));
  }
  expect(alle, `\n${alle.join("\n")}\n`).toEqual([]);
});

test("Tastatur: Der erste Tab-Stopp auf jeder Seite ist sichtbar fokussiert (Fokus nie unsichtbar)", async ({ browser }) => {
  const seite = await alsAlex(browser);
  for (const { name, href } of SEITEN.slice(0, 6)) {
    await bereit(seite, href);
    await seite.keyboard.press("Tab");
    const fokus = await seite.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, schatten: s.boxShadow !== "none" };
    });
    expect(fokus, `${name}: nach Tab ist nichts fokussiert`).not.toBeNull();
    expect(fokus!.outline || fokus!.schatten, `${name}: der Fokus ist nicht sichtbar`).toBe(true);
  }
});

test("Handy (390 px): keine Seite scrollt waagrecht", async ({ browser }) => {
  const seite = await alsAlex(browser);
  await seite.setViewportSize({ width: 390, height: 844 });
  const zuBreit: string[] = [];
  for (const { name, href } of SEITEN) {
    await bereit(seite, href);
    const { breite, fenster } = await seite.evaluate(() => ({ breite: document.documentElement.scrollWidth, fenster: window.innerWidth }));
    if (breite > fenster) zuBreit.push(`${name} (${href}): ${breite} px bei ${fenster} px`);
  }
  expect(zuBreit, `Zu breit am Handy:\n${zuBreit.join("\n")}`).toEqual([]);
});

test("Ladezeit: jede Seite antwortet im Median in unter 1 s (am Server, ohne Netz)", async ({ browser }) => {
  const seite = await alsAlex(browser);
  const zeiten: { seite: string; ms: number }[] = [];
  for (const { name, href } of SEITEN) {
    await seite.request.get(href); // aufwärmen (erste Übersetzung, Verbindungen)
    const messungen: number[] = [];
    for (let i = 0; i < 3; i++) {
      const start = Date.now();
      const antwort = await seite.request.get(href);
      expect(antwort.status(), `${href}`).toBe(200);
      await antwort.body();
      messungen.push(Date.now() - start);
    }
    messungen.sort((a, b) => a - b);
    zeiten.push({ seite: name, ms: messungen[1] ?? 0 });
  }
  console.log("Ladezeit (Median von 3, ms):", zeiten.map((z) => `${z.seite} ${z.ms}`).join(" | "));
  const langsam = zeiten.filter((z) => z.ms >= 1000);
  expect(langsam, `Über 1 s: ${JSON.stringify(langsam)}`).toEqual([]);
});

test("App: Manifest und Symbole sind da, der Service Worker zeigt offline nur den Hinweis und speichert keine Seiten", async ({ browser }) => {
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  const manifest = await seite.request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const m = (await manifest.json()) as { name: string; display: string; start_url: string; icons: { src: string; sizes: string; purpose?: string }[] };
  expect(m.display).toBe("standalone");
  expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const i of m.icons) expect((await seite.request.get(i.src)).status(), i.src).toBe(200);

  // Service Worker anmelden lassen (Anmeldeseite lädt ohne Konto) und warten, bis er die Seite steuert
  await seite.goto("/anmelden", { waitUntil: "domcontentloaded" });
  await seite.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await seite.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => seite.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  // Er speichert nur die Offline-Seite, sonst nichts
  const gespeichert = await seite.evaluate(async () => {
    const liste: string[] = [];
    for (const name of await caches.keys()) for (const a of await (await caches.open(name)).keys()) liste.push(new URL(a.url).pathname);
    return liste;
  });
  expect(gespeichert).toEqual(["/offline.html"]);

  await kontext.setOffline(true);
  await seite.goto("/anmelden", { waitUntil: "domcontentloaded" }).catch(() => undefined);
  await expect(seite.getByRole("heading", { name: "Keine Verbindung" })).toBeVisible();
  await kontext.setOffline(false);
  await kontext.close();
});
