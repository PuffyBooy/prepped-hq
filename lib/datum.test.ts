import { describe, expect, it } from "vitest";
import { datumFuerFeld, datumKurz, datumZeit, uhrzeit } from "@/lib/datum";

describe("Datum in Wiener Zeit", () => {
  it("zeigt 16.12.2026", () => {
    expect(datumKurz("2026-12-16T10:00:00Z")).toBe("16.12.2026");
  });

  it("zeigt Zeit als 18:00 (Winter, MEZ = UTC+1)", () => {
    expect(datumZeit("2026-12-16T17:00:00Z")).toBe("16.12.2026, 18:00");
  });

  it("rechnet um Mitternacht richtig: 31.1.2027 um 23:59 Wiener Zeit ist noch der 31.", () => {
    expect(datumKurz("2027-01-31T22:59:59Z")).toBe("31.01.2027");
    expect(datumFuerFeld("2027-01-31T22:59:59Z")).toBe("2027-01-31");
  });

  it("zeigt einen Strich, wenn es kein Datum gibt", () => {
    expect(datumKurz(null)).toBe("–");
    expect(datumZeit(undefined)).toBe("–");
    expect(uhrzeit(undefined)).toBe("–");
    expect(datumFuerFeld(null)).toBe("");
  });
});
