import { describe, expect, it } from "vitest";
import {
  BEREICHE,
  STANDARD_ROLLEN,
  START_STUFE_EIGENE_ROLLE,
  darfRegel,
  kontoOffen,
  sichtbareBereiche,
  standardStufe,
  stufeGenuegt,
  wirksameStufe,
  type Bereich,
  type Rechtelage,
  type Stufe,
} from "@/lib/rechte-regeln";

/** Rechtelage einer festen Rolle mit den Standard-Stufen (so landet sie beim Seed in der Datenbank) */
function lage(schluessel: string, bereiche: string[] | null = null): Rechtelage {
  const rechte: Partial<Record<string, Stufe>> = {};
  for (const b of BEREICHE) rechte[b] = standardStufe(schluessel, b);
  return { rolleSchluessel: schluessel, rechte, bereiche };
}

describe("Standard-Matrix", () => {
  it("hat für jede feste Rolle und jeden Bereich eine gültige Stufe", () => {
    for (const r of STANDARD_ROLLEN) {
      for (const b of BEREICHE) {
        expect(["voll", "lesen", "keins"]).toContain(standardStufe(r.schluessel, b));
      }
    }
  });

  it("Owner hat überall voll", () => {
    for (const b of BEREICHE) expect(standardStufe("owner", b)).toBe("voll");
  });

  it("Extern sieht nur Social Media und Marken-Ordner (Fertig-wenn Etappe 1)", () => {
    expect(sichtbareBereiche(lage("extern"))).toEqual(["social", "marke"]);
  });

  it("Social Media sieht kein Prepped-Nutzer, keine Meldungen, kein Team (Datenschutz, Etappe 6)", () => {
    const l = lage("social");
    expect(darfRegel(l, "nutzer", "lesen")).toBe(false);
    expect(darfRegel(l, "meldungen", "lesen")).toBe(false);
    expect(darfRegel(l, "team", "lesen")).toBe(false);
    expect(darfRegel(l, "social", "schreiben")).toBe(true);
  });

  it("nur Owner und Admin verwalten das Team", () => {
    for (const r of STANDARD_ROLLEN) {
      const darf = darfRegel(lage(r.schluessel), "team", "schreiben");
      expect(darf, r.name).toBe(r.schluessel === "owner" || r.schluessel === "admin");
    }
  });

  it("Nur lesen darf nirgends schreiben", () => {
    const l = lage("lesen");
    for (const b of BEREICHE) expect(darfRegel(l, b, "schreiben"), b).toBe(false);
  });

  it("Support sieht Prepped-Nutzer, Entwicklung und Nur lesen sehen keine Konten-Aktionen", () => {
    expect(darfRegel(lage("support"), "nutzer", "schreiben")).toBe(true);
    expect(darfRegel(lage("entwicklung"), "nutzer", "schreiben")).toBe(false);
    expect(darfRegel(lage("lesen"), "nutzer", "lesen")).toBe(false);
  });

  it("eine neue eigene Rolle startet wie „Nur lesen“", () => {
    for (const b of BEREICHE) expect(START_STUFE_EIGENE_ROLLE(b)).toBe(standardStufe("lesen", b));
  });
});

describe("Rechte-Regeln", () => {
  it("Lesen braucht mindestens „lesen“, Schreiben braucht „voll“", () => {
    expect(stufeGenuegt("keins", "lesen")).toBe(false);
    expect(stufeGenuegt("lesen", "lesen")).toBe(true);
    expect(stufeGenuegt("lesen", "schreiben")).toBe(false);
    expect(stufeGenuegt("voll", "schreiben")).toBe(true);
  });

  it("Owner hat immer voll, auch wenn in der Datenbank etwas anderes stünde", () => {
    const manipuliert: Rechtelage = { rolleSchluessel: "owner", rechte: { team: "keins" }, bereiche: null };
    expect(wirksameStufe(manipuliert, "team")).toBe("voll");
  });

  it("Bereiche aus der Einladung schränken die Rolle ein, auch den Admin", () => {
    const l = lage("admin", ["social"]);
    expect(darfRegel(l, "social", "schreiben")).toBe(true);
    expect(darfRegel(l, "team", "lesen")).toBe(false);
    expect(sichtbareBereiche(l)).toEqual(["social"]);
  });

  it("Bereiche aus der Einladung geben nie mehr, als die Rolle darf", () => {
    const l = lage("extern", ["social", "postfach"]);
    expect(darfRegel(l, "postfach", "lesen")).toBe(false);
    expect(sichtbareBereiche(l)).toEqual(["social"]);
  });

  it("leere Bereichsliste heißt: alles, was die Rolle darf", () => {
    expect(sichtbareBereiche(lage("extern", []))).toEqual(["social", "marke"]);
  });

  it("unbekannte Bereiche und fehlende Rechte ergeben „keins“", () => {
    expect(wirksameStufe(lage("admin"), "gibt-es-nicht")).toBe("keins");
    expect(wirksameStufe({ rolleSchluessel: null, rechte: {}, bereiche: null }, "heute")).toBe("keins");
  });

  it("Konten ohne Rolle sehen nichts", () => {
    const ohne: Rechtelage = { rolleSchluessel: null, rechte: {}, bereiche: null };
    expect(sichtbareBereiche(ohne)).toEqual([]);
  });

  it("jede Zeile der Matrix hat genau eine Stufe je Rolle", () => {
    const bereiche: Bereich[] = [...BEREICHE];
    expect(bereiche).toHaveLength(20);
    for (const b of bereiche) {
      for (const r of STANDARD_ROLLEN) expect(standardStufe(r.schluessel, b)).toBeDefined();
    }
  });
});

describe("kontoOffen", () => {
  const jetzt = new Date("2026-12-22T12:00:00Z");
  it("aktiv ist offen, unbefristet gesperrt nie, vorübergehend gesperrt erst nach dem Datum", () => {
    expect(kontoOffen("aktiv", null, jetzt)).toBe(true);
    expect(kontoOffen("gesperrt", null, jetzt)).toBe(false);
    expect(kontoOffen("gesperrt", new Date("2026-12-23T00:00:00Z"), jetzt)).toBe(false);
    expect(kontoOffen("gesperrt", new Date("2026-12-22T11:00:00Z"), jetzt)).toBe(true);
  });
});
