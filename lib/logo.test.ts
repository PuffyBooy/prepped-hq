import { describe, expect, it } from "vitest";
import { FARBE, wortmarkeRahmen, wortmarkeTeile } from "@/lib/logo";

// lib/logo.ts ist 1:1 aus dem Prepped-Repo kopiert. Diese Tests sichern nur, dass es nicht versehentlich verändert wird.
describe("Prepped-Logo (aus Prepped übernommen)", () => {
  it("nutzt die Markenfarben", () => {
    expect(FARBE).toEqual({ tinte: "#111111", papier: "#f2f2ec", limette: "#c6f432" });
  });

  it("liefert die Wortmarke mit Klassen zum Umfärben", () => {
    const svg = wortmarkeTeile();
    expect(svg).toContain("logo-schatten");
    expect(svg).toContain("logo-schrift");
    expect(svg).toContain("logo-funken");
  });

  it("lässt in der schlichten Form die Funken weg", () => {
    expect(wortmarkeTeile({ schlicht: true })).not.toContain("logo-funken");
  });

  it("gibt ein sinnvolles Seitenverhältnis zurück", () => {
    expect(wortmarkeRahmen().verhaeltnis).toBeGreaterThan(3);
  });
});
