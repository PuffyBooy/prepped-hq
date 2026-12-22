import { beforeEach, describe, expect, it } from "vitest";
import { bremseTesten, bremseZuruecksetzen, dsnZerlegen, ereignisBauen, fehlerMelden, pfadSaeubern, stackZerlegen, textSaeubern } from "./melden";

const DSN = "https://abc123@o1.ingest.de.sentry.io/42";

describe("Fehler-Meldung an Sentry", () => {
  beforeEach(() => bremseZuruecksetzen());

  it("zerlegt den DSN und lehnt Ungültiges ab", () => {
    expect(dsnZerlegen(DSN)).toEqual({ schluessel: "abc123", url: "https://o1.ingest.de.sentry.io/api/42/envelope/", dsn: DSN });
    expect(dsnZerlegen("")).toBeNull();
    expect(dsnZerlegen("http://abc@host/1")).toBeNull();
    expect(dsnZerlegen("https://host/1")).toBeNull();
  });

  it("säubert Mails, Tokens, Abfrage-Teile und Datenbank-Parameter", () => {
    expect(textSaeubern("Mail an mia@prepped.at fehlgeschlagen")).toBe("Mail an [mail] fehlgeschlagen");
    expect(textSaeubern("Authorization: Bearer geheim123 abgelehnt")).not.toContain("geheim123");
    expect(textSaeubern("Aufruf https://x.at/a?token=abc&x=1 schlug fehl")).toBe("Aufruf https://x.at/a schlug fehl");
    expect(textSaeubern("Failed query: select * from nutzer where email = $1\nparams: mia@prepped.at")).toBe("Failed query: …");
    expect(textSaeubern("Schlüssel 0123456789abcdef0123456789abcdef falsch")).toBe("Schlüssel […] falsch");
    expect(textSaeubern("x".repeat(500)).length).toBeLessThanOrEqual(301);
  });

  it("säubert Pfade", () => {
    expect(pfadSaeubern("/einladung/abcdefghijklmnopqrstuvwxyz123?x=1")).toBe("/einladung/[id]");
  });

  it("zerlegt Stacks ohne Verzeichnis-Kopf", () => {
    const f = stackZerlegen("Error: x\n    at holen (/app/lib/a.ts:10:5)\n    at /app/node_modules/next/dist/x.js:1:2");
    expect(f).toEqual([
      { filename: "node_modules/next/dist/x.js", function: undefined, lineno: 1, colno: 2, in_app: false },
      { filename: "lib/a.ts", function: "holen", lineno: 10, colno: 5, in_app: true },
    ]);
  });

  it("schickt nur Art, gesäuberte Meldung, Stack und Merkmale", () => {
    const fehler = Object.assign(new Error("Kaputt bei mia@prepped.at\ngeheime zweite Zeile"), { digest: "123" });
    const e = ereignisBauen(fehler, { quelle: "server" });
    const text = JSON.stringify(e);
    expect(text).not.toContain("mia@prepped.at");
    expect(text).not.toContain("zweite Zeile");
    expect(e.tags).toEqual({ quelle: "server", fehler_nr: "123" });
  });

  it("meldet nichts ohne DSN und bremst Wiederholungen", async () => {
    const gesendet: string[] = [];
    const sender = async (u: string, i: RequestInit) => void gesendet.push(`${u}|${i.body}`);
    expect(await fehlerMelden(new Error("a"), {}, {}, sender)).toBe(false);
    expect(gesendet).toHaveLength(0);
    const env = { HQ_SENTRY_DSN: DSN };
    expect(await fehlerMelden(new Error("a"), {}, env, sender)).toBe(true);
    expect(await fehlerMelden(new Error("a"), {}, env, sender)).toBe(false);
    expect(await fehlerMelden(new Error("b"), {}, env, sender)).toBe(true);
    expect(gesendet[0]).toContain("https://o1.ingest.de.sentry.io/api/42/envelope/");
  });

  it("wirft nie, auch wenn das Senden scheitert", async () => {
    const env = { HQ_SENTRY_DSN: DSN };
    expect(await fehlerMelden(new Error("c"), {}, env, async () => { throw new Error("netz"); })).toBe(false);
  });

  it("begrenzt auf 30 Meldungen pro Minute", () => {
    let ok = 0;
    for (let i = 0; i < 40; i++) if (bremseTesten(`m${i}`, 1000)) ok++;
    expect(ok).toBe(30);
  });
});
