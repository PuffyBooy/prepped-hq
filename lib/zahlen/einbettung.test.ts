import { describe, expect, it } from "vitest";
import { einbettungenVon } from "./einbettung";

describe("PostHog-Einbettung", () => {
  it("nimmt nur https auf posthog.com und die eigene Domain", () => {
    const r = einbettungenVon("Wachstum|https://eu.posthog.com/embedded/abc, Böse|https://boese.example/x, Alt|http://eu.posthog.com/embedded/z, Eigen|https://ph.firma.at/embedded/q", "https://ph.firma.at");
    expect(r.map((x) => x.titel)).toEqual(["Wachstum", "Eigen"]);
  });
  it("ohne Eintrag oder mit Unsinn kommt eine leere Liste", () => {
    expect(einbettungenVon(undefined)).toEqual([]);
    expect(einbettungenVon("nur-text, |, a|nicht-url")).toEqual([]);
  });
  it("Zugangsdaten in der Adresse werden abgelehnt", () => {
    expect(einbettungenVon("X|https://user:pw@eu.posthog.com/e/1")).toEqual([]);
  });
});
