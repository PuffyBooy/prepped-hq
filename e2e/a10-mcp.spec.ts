import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { alsAlex, alsJonas } from "./chat-hilfe";
import { anmelden, menuePunkte } from "./hilfe";
import { zustandLesen } from "./zustand";

/**
 * Etappe 11 (docs/PLAN.md): KI verbinden (MCP). Geprüft wird der ganze Weg einer KI wie in der Spezifikation: Registrierung, Anmeldung
 * mit dem HQ-Konto (zuerst Login, dann zurück zur Zustimmung), „Erlauben“, Code gegen Token (PKCE), Aufgaben lesen und einen
 * Aufgaben-ENTWURF anlegen, der erst nach „Bestätigen“ zur Aufgabe wird, und „Trennen“ beendet den Zugriff sofort. Außerdem die
 * Rechte je Rolle (Sarah (Extern) kommt nicht hinein). Es gibt keinen echten Claude-Client in der CI: Der Client wird vom Test gespielt.
 * Läuft nach a9-releases.spec.ts im selben Zustand.
 */
test.describe.configure({ mode: "serial" });

const REDIRECT = "http://localhost:33418/callback";
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
let clientId = "";
let zugriff = "";
let refresh = "";

async function registrieren(request: APIRequestContext) {
  const r = await request.post("/oauth/registrieren", { data: { client_name: "Claude Code (hq)", redirect_uris: [REDIRECT] } });
  expect(r.status()).toBe(201);
  return ((await r.json()) as { client_id: string }).client_id;
}

const autorisierenUrl = (id: string, extra: Record<string, string> = {}) =>
  `/oauth/autorisieren?${new URLSearchParams({ client_id: id, redirect_uri: REDIRECT, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "zustand-1", ...extra })}`;

/** Fängt die Weiterleitung zur Adresse der KI ab (dort läuft in der CI nichts) und gibt die Adresse zurück */
async function weiterleitungAbfangen(seite: Page): Promise<() => Promise<URL>> {
  let url: URL | null = null;
  await seite.route("http://localhost:33418/**", async (route) => {
    url = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/html", body: "<p>KI</p>" });
  });
  return async () => {
    await expect.poll(() => url !== null).toBe(true);
    // Jede Weiterleitung wird nur einmal abgeholt: sonst läge beim zweiten Aufruf noch die alte Adresse (mit dem schon eingelösten Code) vor
    const gefunden = url as unknown as URL;
    url = null;
    return gefunden;
  };
}

const mcp = (request: APIRequestContext, token: string, rumpf: unknown) => request.post("/mcp", { headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream" }, data: rumpf });

test("Sarah (Extern) sieht „KI verbinden“ nicht und kommt nicht hinein; /mcp ohne Token gibt 401 mit Hinweis auf die Metadaten", async ({ browser, request }) => {
  const sarah = await (await browser.newContext()).newPage();
  await anmelden(sarah, "sarah@example.at", "ein-sicheres-passwort-1");
  expect(await menuePunkte(sarah)).not.toEqual(expect.arrayContaining(["KI verbinden"]));
  await sarah.goto("/ki");
  await expect(sarah.getByRole("heading", { name: "Kein Zugriff" })).toBeVisible();
  await sarah.context().close();

  const r = await request.post("/mcp", { data: { jsonrpc: "2.0", id: 1, method: "ping" } });
  expect(r.status()).toBe(401);
  expect(r.headers()["www-authenticate"]).toContain("/.well-known/oauth-protected-resource/mcp");
  const meta = await request.get("/.well-known/oauth-authorization-server");
  expect(meta.ok()).toBe(true);
  expect(((await meta.json()) as { code_challenge_methods_supported: string[] }).code_challenge_methods_supported).toEqual(["S256"]);
});

test("Alex sieht die Seite mit der Anleitung und dem Befehl für Claude Code; der Leerzustand ist ein Satz und ein Knopf", async ({ browser }) => {
  const alex = await alsAlex(browser);
  expect(await menuePunkte(alex)).toEqual(expect.arrayContaining(["KI verbinden"]));
  await alex.goto("/ki", { waitUntil: "networkidle" });
  await expect(alex.getByRole("heading", { name: "KI verbinden", level: 1 })).toBeVisible();
  await expect(alex.getByText("Du hast noch keine KI mit HQ verbunden.")).toBeVisible();
  await expect(alex.getByText(/claude mcp add --transport http hq https?:\/\/.+\/mcp/).first()).toBeVisible();
  await expect(alex.getByText("Nach außen immer nachfragen: Mail senden, Post veröffentlichen, Chat-Nachricht schicken")).toBeVisible();
  for (const tab of ["Meine KI", "Automatik", "Team", "Rechte", "Protokoll"]) await expect(alex.getByRole("tab", { name: new RegExp(`^${tab}`) })).toBeVisible();
  await alex.context().close();
});

test("Jonas meldet sich erst an und kommt dann zur Zustimmung zurück; „Abbrechen“ verbindet nichts", async ({ browser }) => {
  clientId = await registrieren((await browser.newContext()).request);
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  const url = await weiterleitungAbfangen(seite);
  await seite.goto(autorisierenUrl(clientId));
  await expect(seite).toHaveURL(/\/anmelden\?weiter=/);
  await seite.getByLabel("E-Mail").fill("jonas@prepped.at");
  await seite.getByLabel("Passwort", { exact: true }).fill(zustandLesen().jonasPw);
  await seite.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(seite.getByText(/möchte sich mit Prepped HQ verbinden, als/)).toBeVisible();
  await expect(seite.getByText("Jonas Leitner")).toBeVisible();
  await seite.getByRole("button", { name: "Abbrechen" }).click();
  const ziel = await url();
  expect(ziel.searchParams.get("error")).toBe("access_denied");
  expect(ziel.searchParams.get("state")).toBe("zustand-1");
  expect(ziel.searchParams.get("code")).toBeNull();
  await kontext.close();
});

test("fremde Weiterleitung und fehlendes PKCE werden nie angesprungen, nur erklärt", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto(autorisierenUrl(clientId, { redirect_uri: "https://boese.example/cb" }));
  await expect(alex.getByText("Die Weiterleitungs-Adresse gehört nicht zu dieser KI.")).toBeVisible();
  await expect(alex).toHaveURL(/\/oauth\/autorisieren/);
  await alex.goto(autorisierenUrl(clientId, { code_challenge_method: "plain" }));
  await expect(alex.getByText(/PKCE mit S256 ist Pflicht/)).toBeVisible();
  await alex.context().close();
});

test("Alex erlaubt die KI: Code gegen Token, Aufgaben lesen, Entwurf anlegen; erst „Bestätigen“ macht eine Aufgabe daraus", async ({ browser }) => {
  const alex = await alsAlex(browser);
  const url = await weiterleitungAbfangen(alex);
  await alex.goto(autorisierenUrl(clientId));
  await expect(alex.getByText(/möchte sich mit Prepped HQ verbinden, als/)).toBeVisible();
  await expect(alex.getByText("Alex Hoebe")).toBeVisible();
  await expect(alex.getByText("Nach „Erlauben“ geht es weiter zu localhost:33418.")).toBeVisible();
  await alex.getByRole("button", { name: "Erlauben" }).click();
  const ziel = await url();
  const code = ziel.searchParams.get("code");
  expect(code).toBeTruthy();
  expect(ziel.searchParams.get("state")).toBe("zustand-1");

  // falscher Verifier scheitert, der richtige nicht (der Code war dann schon verbraucht: darum zuerst der richtige Weg mit neuem Code)
  const falsch = await alex.request.post("/oauth/token", { form: { grant_type: "authorization_code", client_id: clientId, code: code!, redirect_uri: REDIRECT, code_verifier: randomBytes(32).toString("base64url") } });
  expect(falsch.status()).toBe(400);
  await alex.goto(autorisierenUrl(clientId));
  await alex.getByRole("button", { name: "Erlauben" }).click();
  const code2 = (await url()).searchParams.get("code");
  const tr = await alex.request.post("/oauth/token", { form: { grant_type: "authorization_code", client_id: clientId, code: code2!, redirect_uri: REDIRECT, code_verifier: verifier } });
  expect(tr.status()).toBe(200);
  const t = (await tr.json()) as { access_token: string; refresh_token: string };
  zugriff = t.access_token;
  refresh = t.refresh_token;

  const liste = await mcp(alex.request, zugriff, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const namen = ((await liste.json()) as { result: { tools: { name: string }[] } }).result.tools.map((x) => x.name);
  expect(namen).toEqual(expect.arrayContaining(["aufgaben_suchen", "aufgabe_entwerfen", "postfach_entwurf", "social_entwerfen", "fristen_lesen"]));
  const lesen = await mcp(alex.request, zugriff, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "aufgaben_suchen", arguments: {} } });
  expect(lesen.status()).toBe(200);
  expect(await lesen.text()).toContain("aufgaben");
  const entwurf = await mcp(alex.request, zugriff, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "aufgabe_entwerfen", arguments: { titel: "E2E: Story zu Lernmythen planen", beschreibung: "Aus dem Browser-Test", prio: "niedrig" } } });
  expect(entwurf.status()).toBe(200);

  // Auf der Seite: Verbindung, offener Entwurf, noch keine Aufgabe
  await alex.goto("/ki", { waitUntil: "networkidle" });
  await expect(alex.getByText("Claude Code (hq)").first()).toBeVisible();
  await expect(alex.getByRole("heading", { name: "Wartet auf deine Bestätigung" })).toBeVisible();
  await expect(alex.getByLabel("Inhalt des Entwurfs")).toContainText("E2E: Story zu Lernmythen planen");
  await alex.goto("/aufgaben", { waitUntil: "networkidle" });
  await expect(alex.getByText("E2E: Story zu Lernmythen planen")).toHaveCount(0);

  await alex.goto("/ki", { waitUntil: "networkidle" });
  await alex.getByRole("button", { name: "Bestätigen" }).click();
  await expect(alex.getByText(/Bestätigt: PRE-\d+/)).toBeVisible();
  await alex.goto("/aufgaben", { waitUntil: "networkidle" });
  await expect(alex.getByText("E2E: Story zu Lernmythen planen").first()).toBeVisible();
  await alex.context().close();
});

test("Das Protokoll zeigt jeden Aufruf; Trennen beendet den Zugriff sofort (auch das Refresh-Token)", async ({ browser }) => {
  const alex = await alsAlex(browser);
  await alex.goto("/ki", { waitUntil: "networkidle" });
  await alex.getByRole("tab", { name: /^Protokoll/ }).click();
  await expect(alex.getByRole("cell", { name: /Aufgaben-Entwurf angelegt/ }).first()).toBeVisible();
  await expect(alex.getByRole("cell", { name: /Aufgaben gesucht/ }).first()).toBeVisible();
  await alex.getByRole("tab", { name: "Meine KI" }).click();
  await alex.getByRole("button", { name: "Claude Code (hq) trennen" }).click();
  await alex.getByRole("dialog").getByRole("button", { name: "Trennen" }).click();
  await expect(alex.getByText("Getrennt. Der Zugriff ist beendet.")).toBeVisible();

  const nach = await mcp(alex.request, zugriff, { jsonrpc: "2.0", id: 9, method: "tools/list" });
  expect(nach.status()).toBe(401);
  const neu = await alex.request.post("/oauth/token", { form: { grant_type: "refresh_token", client_id: clientId, refresh_token: refresh } });
  expect(neu.status()).toBe(400);
  await alex.reload({ waitUntil: "networkidle" });
  await expect(alex.getByText("Du hast noch keine KI mit HQ verbunden.")).toBeVisible();
  await alex.context().close();
});

test("Jonas (Entwicklung) sieht die Owner-Tabs nicht", async ({ browser }) => {
  const jonas = await alsJonas(browser);
  await jonas.goto("/ki", { waitUntil: "networkidle" });
  await expect(jonas.getByRole("heading", { name: "KI verbinden", level: 1 })).toBeVisible();
  // Nicht-Owner sehen nur „Meine KI“ und „Automatik“, nie Team, Rechte oder Protokoll
  await expect(jonas.getByRole("tab")).toHaveCount(2);
  for (const tab of ["Team", "Rechte", "Protokoll"]) await expect(jonas.getByRole("tab", { name: new RegExp(`^${tab}`) })).toHaveCount(0);
  await expect(jonas.getByText("Rechte je Rolle")).toHaveCount(0);
  await jonas.context().close();
});
