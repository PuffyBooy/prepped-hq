import { describe, expect, it } from "vitest";
import { ERKLAERUNG_ABSCHNITTE, erklaerungOffen, erklaerungStatus } from "./erklaerung";

describe("Mitarbeitererklärung", () => {
  it("ist offen, solange nie oder nur einer älteren Fassung zugestimmt wurde", () => {
    expect(erklaerungOffen(null)).toBe(true);
    expect(erklaerungOffen(undefined)).toBe(true);
    expect(erklaerungOffen(1, 2)).toBe(true);
    expect(erklaerungOffen(1, 1)).toBe(false);
    expect(erklaerungOffen(3, 2)).toBe(false);
  });

  it("zeigt den Status für die Team-Liste", () => {
    expect(erklaerungStatus(null, null)).toEqual({ text: "offen", offen: true });
    expect(erklaerungStatus(1, new Date(), 2).offen).toBe(true);
    expect(erklaerungStatus(2, new Date(), 2)).toEqual({ text: "zugestimmt", offen: false });
  });

  it("nennt Bezahlung, Anteil, Rechte und bisherige wie künftige Mitarbeit", () => {
    const alles = ERKLAERUNG_ABSCHNITTE.map((a) => a.text).join(" ");
    expect(alles).toMatch(/bisher/);
    expect(alles).toMatch(/künftig/);
    expect(alles).toMatch(/kein Anspruch auf Bezahlung/);
    expect(alles).toMatch(/keinen Anteil/);
    expect(alles).toMatch(/schon vor dieser Zustimmung/);
  });
});
