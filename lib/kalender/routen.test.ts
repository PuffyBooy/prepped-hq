import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { googleVerbindung, protokoll } from "@/lib/db/schema";
import { googleHttpSetzen } from "@/lib/integrationen/google-kalender";
import { tokenLesen } from "@/lib/kalender/google-sync";
import type { Zugriff } from "@/lib/rechte";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

// Die Routen fragen „wer ist angemeldet?“ bei der Sitzung; im Test steuern wir das selbst (alles andere ist echt)
const wer = vi.hoisted(() => ({ zugriff: null as unknown }));
vi.mock("@/lib/sitzung", () => ({ aktuellerZugriff: async () => wer.zugriff }));

import { GET as callback } from "@/app/api/google/callback/route";
import { GET as start } from "@/app/api/google/start/route";

const alt = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, key: process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL, url: process.env.HQ_URL };
const setze = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };

describe.skipIf(!datenbankDa)("Google-Routen: Start und Rückruf (mit Datenbank, Google als Mock)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  beforeAll(() => {
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL = randomBytes(32).toString("base64");
    process.env.HQ_URL = "https://team.example.test";
  });
  afterAll(async () => {
    setze("GOOGLE_CLIENT_ID", alt.id); setze("GOOGLE_CLIENT_SECRET", alt.secret); setze("HQ_VERSCHLUESSELUNG_SCHLUESSEL", alt.key); setze("HQ_URL", alt.url);
    await schliesseDb();
  });
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    wer.zugriff = await zugriffVon(team.alex);
  });
  afterEach(() => googleHttpSetzen());

  const ziel = (r: Response) => r.headers.get("location") ?? "";

  it("Start: ohne Anmeldung zur Anmeldung, ohne Recht zurück zum Kalender, ohne Einrichtung mit Hinweis", async () => {
    wer.zugriff = null;
    expect(ziel(await start())).toBe("https://team.example.test/anmelden");
    wer.zugriff = (await zugriffVon(team.sarah)) satisfies Zugriff;
    expect(ziel(await start())).toBe("https://team.example.test/kalender?google=kein-recht");
    wer.zugriff = await zugriffVon(team.jonas);
    expect(ziel(await start())).toMatch(/^https:\/\/accounts\.google\.com\//);
    wer.zugriff = await zugriffVon(team.alex);
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(ziel(await start())).toBe("https://team.example.test/kalender?google=nicht-eingerichtet");
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  });

  it("Start: schickt zu Google und merkt sich den state in einem httpOnly-Cookie", async () => {
    const r = await start();
    expect(r.status).toBe(302);
    const u = new URL(ziel(r));
    expect(u.origin).toBe("https://accounts.google.com");
    const state = u.searchParams.get("state") ?? "";
    expect(state).toHaveLength(48);
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`hq_google_state=${state}`);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Secure/);
  });

  it("Rückruf: ein state, der nicht zum Cookie passt, wird abgewiesen und nichts gespeichert", async () => {
    const anfrage = (cookie: string | null, q: string) => new Request(`https://team.example.test/api/google/callback?${q}`, { headers: cookie ? { cookie } : {} });
    expect(ziel(await callback(anfrage("hq_google_state=aaa", "code=x&state=bbb")))).toMatch(/google=state-falsch$/);
    expect(ziel(await callback(anfrage(null, "code=x&state=bbb")))).toMatch(/google=state-falsch$/);
    expect(ziel(await callback(anfrage("hq_google_state=aaa", "error=access_denied&state=aaa")))).toMatch(/google=abgelehnt$/);
    expect(await db().select().from(googleVerbindung)).toHaveLength(0);
  });

  it("Rückruf: tauscht den Code, speichert den Token verschlüsselt und protokolliert die Verbindung", async () => {
    googleHttpSetzen(async (url) => {
      if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: "zugriff-0", refresh_token: "refresh-geheim", expires_in: 3600 }), { status: 200 });
      if (url.endsWith("/calendars/primary")) return new Response(JSON.stringify({ id: "alex@example.test" }), { status: 200 });
      return new Response("{}", { status: 404 });
    });
    const r = await callback(new Request("https://team.example.test/api/google/callback?code=abc&state=zufall", { headers: { cookie: "x=1; hq_google_state=zufall" } }));
    expect(ziel(r)).toBe("https://team.example.test/kalender?google=verbunden");
    expect(r.headers.get("set-cookie")).toMatch(/hq_google_state=;.*Max-Age=0/);
    const [v] = await db().select().from(googleVerbindung);
    expect(v).toMatchObject({ kontoId: team.alex, googleMail: "alex@example.test" });
    expect(v?.tokenEnc).not.toContain("refresh-geheim");
    expect(tokenLesen(v?.tokenEnc ?? "").refresh).toBe("refresh-geheim");
    const p = await db().select().from(protokoll);
    expect(p.map((x) => [x.was, x.ziel, x.art])).toEqual([["Google Kalender verbunden", "alex@example.test", "kalender"]]);
  });

  it("Rückruf: Fehler bei Google führen zu einer ruhigen Meldung, ohne Token im Log oder in der Datenbank", async () => {
    googleHttpSetzen(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    const r = await callback(new Request("https://team.example.test/api/google/callback?code=abc&state=zufall", { headers: { cookie: "hq_google_state=zufall" } }));
    expect(ziel(r)).toMatch(/google=fehler$/);
    expect(await db().select().from(googleVerbindung)).toHaveLength(0);
  });
});
