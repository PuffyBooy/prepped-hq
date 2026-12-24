import { describe, expect, it } from "vitest";
import { erklaerungPdf, zustimmungDatum } from "./erklaerung-pdf";

describe("Bestätigungs-PDF der Mitarbeitererklärung", () => {
  it("schreibt Datum in Wiener Zeit", () => {
    expect(zustimmungDatum(new Date("2026-12-24T17:00:00Z"))).toBe("24.12.2026 um 18:00");
    expect(zustimmungDatum(new Date("2026-07-01T10:05:00Z"))).toBe("01.07.2026 um 12:05");
  });

  it("erzeugt ein PDF", async () => {
    const pdf = await erklaerungPdf({ name: "Mia Berger", am: new Date("2026-12-24T17:00:00Z") });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });
});
