import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FUNNEL_SQL, KOHORTEN_SQL, posthogHttpSetzen, posthogLesen } from "@/lib/integrationen/posthog";
import { sentryHttpSetzen, sentryTop5 } from "@/lib/integrationen/sentry";

let alt: NodeJS.ProcessEnv;
beforeEach(() => { alt = { ...process.env }; });
afterEach(() => { sentryHttpSetzen(); posthogHttpSetzen(); process.env = alt; });

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
const SENTRY_ENV = env({ SENTRY_AUTH_TOKEN: "sntrys_geheim", SENTRY_ORG: "prepped" });
const PH_ENV = env({ POSTHOG_PROJEKT_ID: "12345", POSTHOG_API_KEY: "phx_geheim" });

describe("Sentry (Mock)", () => {
  it("ohne Token: nicht verbunden, kein Aufruf", async () => {
    let n = 0;
    sentryHttpSetzen(async () => { n++; return new Response("{}"); });
    expect((await sentryTop5(env({}))).zustand).toBe("nicht_verbunden");
    expect(n).toBe(0);
  });

  it("holt die 5 häufigsten offenen Fehler und kürzt auf nötige Felder; Links nur mit https", async () => {
    const urls: string[] = [];
    sentryHttpSetzen(async (url, init) => {
      urls.push(url);
      expect((init?.headers as Record<string, string>).authorization).toBe("Bearer sntrys_geheim");
      return Response.json([
        { id: "1", title: "TypeError: x is undefined", culprit: "app/api/x", count: "412", lastSeen: "2026-12-20T08:00:00Z", project: { slug: "prepped" }, permalink: "https://sentry.io/issues/1/", user: { email: "x@example.at" } },
        { id: 2, title: "Zweiter", culprit: null, count: 3, project: {}, permalink: "javascript:alert(1)" },
      ]);
    });
    const a = await sentryTop5(SENTRY_ENV);
    expect(a.zustand).toBe("ok");
    if (a.zustand !== "ok") return;
    expect(a.daten[0]).toEqual({ id: "1", titel: "TypeError: x is undefined", ort: "app/api/x", anzahl: 412, zuletzt: "2026-12-20T08:00:00Z", projekt: "prepped", link: "https://sentry.io/issues/1/" });
    expect(a.daten[1]!.link).toBeNull();
    expect(JSON.stringify(a)).not.toContain("example.at");
    expect(urls[0]).toContain("/api/0/organizations/prepped/issues/");
    expect(urls[0]).toContain("limit=5");
  });

  it("Fehler und Zeitlimit werden zum Fehlerzustand", async () => {
    sentryHttpSetzen(async () => new Response("no", { status: 401 }));
    expect(await sentryTop5(SENTRY_ENV)).toMatchObject({ zustand: "fehler", status: 401 });
    sentryHttpSetzen((_u, init) => new Promise((_a, nein) => init?.signal?.addEventListener("abort", () => nein(new Error("abort")))));
    expect(await sentryTop5(SENTRY_ENV, 20)).toMatchObject({ zustand: "fehler", grund: expect.stringContaining("Zeitlimit") });
  });
});

describe("PostHog (Mock)", () => {
  it("ohne Schlüssel: nicht verbunden", async () => {
    expect((await posthogLesen(30, env({}))).zustand).toBe("nicht_verbunden");
  });

  it("liefert nur Summen; jede Abfrage zählt nur und schließt unter 14 aus", async () => {
    const abfragen: string[] = [];
    posthogHttpSetzen(async (_url, init) => {
      const q = (JSON.parse(String(init?.body)) as { query: { query: string } }).query.query;
      abfragen.push(q);
      return Response.json({ results: q.includes("group by event") ? [["registriert", 100], ["stoff_hochgeladen", 40]] : [["2026-12-14", 20, 8, 5]] });
    });
    const a = await posthogLesen(30, PH_ENV);
    expect(a.zustand).toBe("ok");
    if (a.zustand !== "ok") return;
    expect(a.daten.trichter.map((s) => [s.ereignis, s.personen])).toEqual([["registriert", 100], ["onboarding_abgeschlossen", 0], ["stoff_hochgeladen", 40], ["uebung_beantwortet", 0]]);
    expect(a.daten.kohorten).toEqual([{ woche: "2026-12-14", n: 20, w1: 8, w4: 5 }]);
    expect(abfragen).toHaveLength(2);
    for (const q of [FUNNEL_SQL(30), KOHORTEN_SQL]) {
      expect(q).toContain("!= 'u14'");
      expect(q).not.toMatch(/properties\.email|select \*/i);
    }
  });

  it("Fehler wird zum Fehlerzustand ohne Schlüssel im Text", async () => {
    posthogHttpSetzen(async () => new Response("no", { status: 403 }));
    const a = await posthogLesen(30, PH_ENV);
    expect(a).toMatchObject({ zustand: "fehler", status: 403 });
    expect(JSON.stringify(a)).not.toContain("phx_geheim");
  });
});
