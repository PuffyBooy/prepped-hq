import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  aktiveInstallation, eingerichteteInstallationen, externIdMitPraefix, fuerJedeInstallation, installationAusCookie, installationen, mitInstallation,
} from "@/lib/integrationen/installationen";
import { kennzahlenLesen, preppedEingerichtet, preppedFehlt, preppedHttpSetzen, type PreppedHttp } from "@/lib/integrationen/prepped";
import { KENNZAHLEN, neuesPreppedMock, SCHLUESSEL } from "@/test/prepped-mock";

/**
 * Etappe 15: mehrere Prepped-Installationen. Reine Logik und Client gegen nachgebaute Prepped-Server (kein Netz, keine Datenbank).
 * Jede Installation hat ihren eigenen Mock mit eigenem Schlüssel; der Router schickt je nach Adresse an den richtigen.
 */
const SC_SCHLUESSEL = "hq_sc_schluessel_nur_fuer_tests";
const URL_PREPPED = "http://127.0.0.1:3020";
const URL_SC = "http://127.0.0.1:3010";

let alt: NodeJS.ProcessEnv;
beforeEach(() => {
  alt = { ...process.env };
  process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL;
  process.env.PREPPED_INTERN_URL = URL_PREPPED;
  process.env.SC_HQ_SCHLUESSEL = SC_SCHLUESSEL;
  delete process.env.SC_INTERN_URL;
});
afterEach(() => { preppedHttpSetzen(); process.env = alt; });

/** Zwei Mocks hinter einem Router (nach Adresse) */
function zweiMocks(opt: { sc?: Parameters<typeof neuesPreppedMock>[0] } = {}) {
  const p = neuesPreppedMock();
  const sc = neuesPreppedMock({ schluessel: SC_SCHLUESSEL, ...opt.sc });
  const alle: { url: string; kopf: Record<string, string> }[] = [];
  const handler: PreppedHttp = (url, init) => {
    alle.push({ url, kopf: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v])) });
    return (url.startsWith(URL_SC) ? sc : p).handler(url, init);
  };
  preppedHttpSetzen(handler);
  return { p, sc, alle };
}

describe("Liste der Installationen (aus der .env)", () => {
  it("prepped ist Standard; Sacré Coeur erscheint nur mit Schlüssel; Standard-Adresse 127.0.0.1:3010", () => {
    delete process.env.SC_HQ_SCHLUESSEL;
    expect(installationen().map((i) => [i.kennung, i.eingerichtet])).toEqual([["prepped", true], ["sacre-coeur", false]]);
    expect(eingerichteteInstallationen().map((i) => i.kennung)).toEqual(["prepped"]);
    process.env.SC_HQ_SCHLUESSEL = SC_SCHLUESSEL;
    const sc = installationen().find((i) => i.kennung === "sacre-coeur")!;
    expect(sc).toMatchObject({ eingerichtet: true, url: URL_SC, name: "Sacré Coeur", praefix: "sc:" });
    process.env.SC_INTERN_URL = "http://weiche-sc:3000/";
    expect(installationen().find((i) => i.kennung === "sacre-coeur")!.url).toBe("http://weiche-sc:3000");
  });

  it("die Liste enthält nie einen Schlüssel", () => {
    expect(JSON.stringify(installationen())).not.toContain(SC_SCHLUESSEL);
    expect(JSON.stringify(installationen())).not.toContain(SCHLUESSEL);
  });

  it("externe IDs: prepped unverändert, Sacré Coeur mit Präfix sc:", async () => {
    expect(externIdMitPraefix("sa-1")).toBe("sa-1");
    expect(await mitInstallation("sacre-coeur", async () => externIdMitPraefix("sa-1"))).toBe("sc:sa-1");
  });
});

describe("Cookie hq_installation: serverseitig gegen die Liste geprüft", () => {
  it("nur eingerichtete Installationen werden angenommen, alles andere ergibt prepped", () => {
    expect(installationAusCookie("sacre-coeur")).toBe("sacre-coeur");
    expect(installationAusCookie("prepped")).toBe("prepped");
    for (const boese of [undefined, null, "", "unbekannt", "SACRE-COEUR", "sacre-coeur ", "../prepped", "sc:"]) expect(installationAusCookie(boese)).toBe("prepped");
    delete process.env.SC_HQ_SCHLUESSEL;
    expect(installationAusCookie("sacre-coeur")).toBe("prepped");
  });
});

describe("Client: Installation wählen", () => {
  it("ohne Kontext gilt prepped (wie bisher); mit Kontext die gewählte Installation", async () => {
    const { p, sc } = zweiMocks();
    expect(aktiveInstallation()).toBe("prepped");
    expect(await kennzahlenLesen(30)).toMatchObject({ zustand: "ok" });
    expect(p.aufrufe).toHaveLength(1);
    expect(sc.aufrufe).toHaveLength(0);
    await mitInstallation("sacre-coeur", async () => {
      expect(aktiveInstallation()).toBe("sacre-coeur");
      expect(await kennzahlenLesen(30)).toMatchObject({ zustand: "ok" });
    });
    expect(p.aufrufe).toHaveLength(1);
    expect(sc.aufrufe).toHaveLength(1);
    expect(aktiveInstallation()).toBe("prepped");
  });

  it("Schlüssel und Adresse der anderen Installation werden nie gesendet", async () => {
    const { alle } = zweiMocks();
    await kennzahlenLesen(30);
    await mitInstallation("sacre-coeur", () => kennzahlenLesen(7));
    await Promise.all([kennzahlenLesen(7), mitInstallation("sacre-coeur", () => kennzahlenLesen(30))]);
    expect(alle.length).toBe(4);
    for (const a of alle) {
      const sc = a.url.startsWith(URL_SC);
      expect(a.kopf.authorization).toBe(`Bearer ${sc ? SC_SCHLUESSEL : SCHLUESSEL}`);
      expect(a.kopf.authorization).not.toContain(sc ? SCHLUESSEL : SC_SCHLUESSEL);
    }
  });

  it("zwei gleichzeitige Aufrufe in verschiedenen Installationen vermischen sich nicht", async () => {
    zweiMocks({ sc: { antworten: { "/api/intern/hq/kennzahlen": { ...KENNZAHLEN, konten: { ...KENNZAHLEN.konten, gesamt: 111 } } } } });
    const [a, b] = await Promise.all([kennzahlenLesen(30), mitInstallation("sacre-coeur", () => kennzahlenLesen(30))]);
    expect(a.zustand === "ok" && a.daten.konten.gesamt).toBe(KENNZAHLEN.konten.gesamt);
    expect(b.zustand === "ok" && b.daten.konten.gesamt).toBe(111);
  });

  it("eingerichtet/fehlt beziehen sich auf die aktive Installation, der Schlüssel steht nie im Text", async () => {
    delete process.env.SC_HQ_SCHLUESSEL;
    const m = zweiMocks();
    expect(preppedEingerichtet()).toBe(true);
    await mitInstallation("sacre-coeur", async () => {
      expect(preppedEingerichtet()).toBe(false);
      expect(preppedFehlt()).toMatch(/Sacré Coeur/);
      expect(await kennzahlenLesen(30)).toMatchObject({ zustand: "nicht_verbunden" });
    });
    expect(m.sc.aufrufe).toHaveLength(0);
    // unbekannte Kennung: nicht verbunden, kein Aufruf
    await mitInstallation("gibt-es-nicht", async () => {
      expect(preppedEingerichtet()).toBe(false);
      expect(await kennzahlenLesen(30)).toMatchObject({ zustand: "nicht_verbunden" });
    });
    expect(m.alle).toHaveLength(0);
  });

  it("abgelehnter Schlüssel: Fehlertext ohne Schlüssel", async () => {
    process.env.SC_HQ_SCHLUESSEL = "falscher_schluessel_geheim";
    zweiMocks();
    const a = await mitInstallation("sacre-coeur", () => kennzahlenLesen(30));
    expect(a).toMatchObject({ zustand: "fehler", status: 401 });
    expect(JSON.stringify(a)).not.toContain("falscher_schluessel_geheim");
  });
});

describe("Worker-Schleife: fuerJedeInstallation", () => {
  it("läuft für jede eingerichtete Installation in ihrem Kontext, ohne Schlüssel nicht", async () => {
    const gesehen: string[] = [];
    const r = await fuerJedeInstallation(async (i) => { gesehen.push(`${i.kennung}:${aktiveInstallation()}`); return 1; });
    expect(gesehen).toEqual(["prepped:prepped", "sacre-coeur:sacre-coeur"]);
    expect(r.map((x) => x.ergebnis)).toEqual([1, 1]);
    delete process.env.SC_HQ_SCHLUESSEL;
    gesehen.length = 0;
    await fuerJedeInstallation(async (i) => { gesehen.push(i.kennung); });
    expect(gesehen).toEqual(["prepped"]);
    delete process.env.PREPPED_HQ_SCHLUESSEL;
    expect(await fuerJedeInstallation(async () => 1)).toEqual([]);
  });

  it("fällt eine Installation aus, läuft die andere trotzdem", async () => {
    const stumm = console.error;
    console.error = () => {};
    try {
      const r = await fuerJedeInstallation(async (i) => { if (i.kennung === "prepped") throw new Error("kaputt"); return "ok"; });
      expect(r).toEqual([{ installation: "prepped", fehler: "Error" }, { installation: "sacre-coeur", ergebnis: "ok" }]);
    } finally { console.error = stumm; }
  });
});
