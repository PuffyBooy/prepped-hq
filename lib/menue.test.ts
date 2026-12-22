import { describe, expect, it } from "vitest";
import { ALLE_PUNKTE, menueFuerRolle } from "./menue";

const alle = ALLE_PUNKTE.map((p) => p.bereich);
const namen = (r: string | null, sichtbar: string[]) => menueFuerRolle(r, sichtbar).gruppen.flatMap((g) => g.punkte.map((p) => p.bereich));

describe("Menü je nach Rolle", () => {
  it("Owner, Admin und eigene Rollen behalten die drei Gruppen, Firma startet zu", () => {
    for (const r of ["owner", "admin", "eigene-rolle", null]) {
      const a = menueFuerRolle(r, alle);
      expect(a.gruppen.map((g) => g.name)).toEqual(["Arbeiten", "Bereiche", "Firma"]);
      expect(a.zuStart).toEqual(["Firma"]);
    }
  });

  it("Social Media sieht oben Social, Marke, Wissen und KI, der Rest steht unter Mehr", () => {
    const a = menueFuerRolle("social", alle);
    expect(a.gruppen.map((g) => g.name)).toEqual(["Arbeiten", "Für dich", "Mehr"]);
    expect(a.gruppen[1]?.punkte.map((p) => p.bereich)).toEqual(["social", "marke", "wissen", "ki"]);
    expect(a.zuStart).toEqual(["Mehr"]);
  });

  it("zeigt nie mehr, als die Rechte hergeben, und nichts doppelt", () => {
    const sichtbar = ["heute", "chat", "aufgaben", "kalender", "social", "marke", "wissen"];
    const liste = namen("social", sichtbar);
    expect(liste.sort()).toEqual([...sichtbar].sort());
    expect(new Set(liste).size).toBe(liste.length);
  });

  it("alle Punkte mit Recht bleiben erreichbar (nur anders angeordnet)", () => {
    for (const r of ["social", "entwicklung", "support"]) expect(namen(r, alle).sort()).toEqual([...alle].sort());
  });
});
