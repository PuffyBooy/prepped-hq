import { describe, expect, it } from "vitest";
import { ersteSchritte, gueltigeHinweisId } from "./hinweise-regeln";

describe("Hinweise", () => {
  it("erlaubt nur bekannte IDs", () => {
    expect(gueltigeHinweisId("besucht:chat")).toBe(true);
    expect(gueltigeHinweisId("hinweis:social")).toBe(true);
    expect(gueltigeHinweisId("erste-schritte")).toBe(true);
    expect(gueltigeHinweisId("besucht:team")).toBe(false);
    expect(gueltigeHinweisId("x".repeat(500))).toBe(false);
  });
  it("zeigt nur Schritte für sichtbare Seiten und merkt Erledigtes", () => {
    const s = ersteSchritte({ hatZweitenFaktor: true, gesehen: new Set(["besucht:chat"]), bereiche: ["chat", "kalender"] });
    expect(s.map((x) => x.id)).toEqual(["zfa", "chat", "kalender"]);
    expect(s.find((x) => x.id === "chat")?.erledigt).toBe(true);
    expect(s.find((x) => x.id === "kalender")?.erledigt).toBe(false);
  });
});
