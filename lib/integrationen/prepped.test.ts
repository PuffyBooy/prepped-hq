import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { datenschutzLesen, kennzahlenLesen, kiKostenLesen, kontenLesen, kontoLesen, preppedAktion, preppedAufruf, preppedEingerichtet, preppedHttpSetzen, serverLesen } from "@/lib/integrationen/prepped";
import { kennzahlenSchema } from "@/lib/prepped-vertrag";
import { KENNZAHLEN, neuesPreppedMock, NUTZUNG, SCHLUESSEL } from "@/test/prepped-mock";

let alt: NodeJS.ProcessEnv;
beforeEach(() => { alt = { ...process.env }; process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL; process.env.PREPPED_INTERN_URL = "http://127.0.0.1:3020"; });
afterEach(() => { preppedHttpSetzen(); process.env = alt; });

const wer = { id: "konto-1", rolle: "Support" };

describe("Prepped-Client (gegen nachgebautes Prepped, NICHT gegen echtes)", () => {
  it("ohne Schlüssel: „nicht verbunden“ und es geht gar kein Aufruf raus", async () => {
    delete process.env.PREPPED_HQ_SCHLUESSEL;
    const m = neuesPreppedMock();
    preppedHttpSetzen(m.handler);
    expect(preppedEingerichtet()).toBe(false);
    const a = await kennzahlenLesen(30, wer);
    expect(a.zustand).toBe("nicht_verbunden");
    expect(m.aufrufe).toHaveLength(0);
    expect((await preppedAktion("sperren", { kontoId: "k-1" }, wer)).zustand).toBe("nicht_verbunden");
    expect(m.aufrufe).toHaveLength(0);
  });

  it("schickt Schlüssel als Bearer, Akteur, Rolle, Anfrage-ID und Vertragsversion mit und gibt geprüfte Daten zurück", async () => {
    const m = neuesPreppedMock();
    preppedHttpSetzen(m.handler);
    const a = await kennzahlenLesen(7, wer);
    expect(a).toMatchObject({ zustand: "ok", stand: "2026-12-20T10:00:00Z" });
    const k = m.aufrufe[0]!;
    expect(k.methode).toBe("GET");
    expect(k.pfad).toBe("/api/intern/hq/kennzahlen");
    expect(k.query).toEqual({ tage: "7" });
    expect(k.kopf.authorization).toBe(`Bearer ${SCHLUESSEL}`);
    expect(k.kopf["x-hq-akteur"]).toBe("konto-1");
    expect(k.kopf["x-hq-rolle"]).toBe("Support");
    expect(k.kopf["x-hq-vertrag"]).toBe("2");
    expect(k.kopf["x-hq-anfrage"]).toMatch(/^[0-9a-f-]{36}$/);
    if (a.zustand === "ok") expect(a.daten.konten.gesamt).toBe(KENNZAHLEN.konten.gesamt);
  });

  it("lädt alle Lese-Pfade des Vertrags", async () => {
    const m = neuesPreppedMock();
    preppedHttpSetzen(m.handler);
    const r = await Promise.all([kiKostenLesen(wer), serverLesen(wer), datenschutzLesen(wer), kontenLesen({ suche: "fuchs", alter: "u14", seite: 2 }, wer), kontoLesen("k-2481", wer)]);
    expect(r.map((x) => x.zustand)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(m.aufrufe.map((x) => x.pfad)).toEqual(["/api/intern/hq/ki-kosten", "/api/intern/hq/server", "/api/intern/hq/datenschutz-anfragen", "/api/intern/hq/konten", "/api/intern/hq/konten/k-2481"]);
    expect(m.aufrufe[3]!.query).toEqual({ suche: "fuchs", alter: "u14", seite: "2" });
  });

  it("falscher Schlüssel (401): Fehlerzustand mit ruhigem Text, ohne den Schlüssel zu nennen", async () => {
    const m = neuesPreppedMock({ schluessel: "ein-ganz-anderer" });
    preppedHttpSetzen(m.handler);
    const a = await kennzahlenLesen(30, wer);
    expect(a).toMatchObject({ zustand: "fehler", status: 401 });
    expect(JSON.stringify(a)).not.toContain(SCHLUESSEL);
  });

  it("Serverfehler und Fehlertext aus dem Vertrag werden als Fehlerzustand gezeigt, nie als Absturz", async () => {
    preppedHttpSetzen(async () => Response.json({ fehler: { code: "datenbank", text: "Datenbank nicht erreichbar" } }, { status: 503 }));
    expect(await serverLesen(wer)).toMatchObject({ zustand: "fehler", status: 503, grund: "Datenbank nicht erreichbar" });
    preppedHttpSetzen(async () => new Response("<html>Bad Gateway</html>", { status: 502 }));
    expect(await serverLesen(wer)).toMatchObject({ zustand: "fehler", status: 502, grund: "Prepped antwortet mit Status 502." });
  });

  it("Antwort, die nicht zum Vertrag passt, wird abgewiesen", async () => {
    const m = neuesPreppedMock({ antworten: { "/api/intern/hq/kennzahlen": { ...KENNZAHLEN, retentionW4: 7 } } });
    preppedHttpSetzen(m.handler);
    expect(await kennzahlenLesen(30, wer)).toMatchObject({ zustand: "fehler", grund: expect.stringContaining("passt nicht zum vereinbarten Format") });
    preppedHttpSetzen(async () => new Response("kein json", { status: 200 }));
    expect((await kennzahlenLesen(30, wer)).zustand).toBe("fehler");
  });

  it("Zeitlimit: antwortet Prepped nicht, kommt der Fehlerzustand rechtzeitig statt zu hängen", async () => {
    preppedHttpSetzen((_url, init) => new Promise<Response>((_ok, nein) => init?.signal?.addEventListener("abort", () => nein(new DOMException("abgebrochen", "AbortError")))));
    const t0 = Date.now();
    const a = await preppedAufruf("GET", "/api/intern/hq/kennzahlen", kennzahlenSchema, { zeitlimitMs: 30 });
    expect(a).toMatchObject({ zustand: "fehler", grund: expect.stringContaining("antwortet nicht") });
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it("Netzfehler (Prepped aus): Fehlerzustand, in dem keine Adresse und kein Schlüssel stehen", async () => {
    preppedHttpSetzen(async () => { throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:3020"); });
    const a = await kennzahlenLesen(30, wer);
    expect(a).toMatchObject({ zustand: "fehler" });
    expect(JSON.stringify(a)).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|hq_test/);
  });

  it("unter 14: Nutzungsdaten kommen im HQ nie an, auch wenn Prepped sie versehentlich mitschickt", async () => {
    const m = neuesPreppedMock({ u14MitNutzung: true });
    preppedHttpSetzen(m.handler);
    const u14 = await kontoLesen("k-77", wer);
    expect(u14.zustand === "ok" && u14.daten.nutzung).toBeNull();
    const ab14 = await kontoLesen("k-2481", wer);
    expect(ab14.zustand === "ok" && ab14.daten.nutzung).toEqual(NUTZUNG);
  });

  it("Felder außerhalb des Vertrags (Mail-Adresse, Tutor-Chat) werden verworfen", async () => {
    const m = neuesPreppedMock({ zusatzFelder: true });
    preppedHttpSetzen(m.handler);
    const [liste, detail] = await Promise.all([kontenLesen({}, wer), kontoLesen("k-2481", wer)]);
    expect(JSON.stringify(liste)).not.toMatch(/example\.at/);
    expect(JSON.stringify(detail)).not.toMatch(/example\.at|Hallo|tutorChat/);
  });

  it("Aktionen gehen als POST mit JSON-Body an /aktionen/<name>", async () => {
    const m = neuesPreppedMock();
    preppedHttpSetzen(m.handler);
    const a = await preppedAktion("tutor-limit", { kontoId: "k-2481", tutorLimitTag: 10 }, wer);
    expect(a).toMatchObject({ zustand: "ok", daten: { ok: true } });
    expect(m.aufrufe[0]).toMatchObject({ methode: "POST", pfad: "/api/intern/hq/aktionen/tutor-limit", body: { kontoId: "k-2481", tutorLimitTag: 10 } });
    expect(m.aufrufe[0]!.kopf["content-type"]).toBe("application/json");
  });
});
