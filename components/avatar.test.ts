import { describe, expect, it } from "vitest";
import { kuerzel } from "@/components/avatar";

describe("kuerzel", () => {
  it("nimmt Vor- und Nachname", () => {
    expect(kuerzel("Mia Berger")).toBe("MB");
    expect(kuerzel("Alex Hoebe")).toBe("AH");
  });

  it("nimmt bei mehreren Namensteilen den ersten und den letzten", () => {
    expect(kuerzel("Anna Maria Huber")).toBe("AH");
  });

  it("nimmt bei einem Namen die ersten zwei Buchstaben", () => {
    expect(kuerzel("Sarah")).toBe("SA");
  });

  it("liefert bei leerem Namen ein Fragezeichen", () => {
    expect(kuerzel("   ")).toBe("?");
  });
});
