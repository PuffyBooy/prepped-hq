import { describe, expect, it } from "vitest";
import { BEREICHE, sichtbareBereiche, standardStufe, type Rechtelage, type Stufe } from "@/lib/rechte-regeln";
import { likeMuster, seitenSuchen, vereinfachen } from "@/lib/suche-regeln";

function sichtbarFuer(rolle: string): string[] {
  const rechte: Partial<Record<string, Stufe>> = {};
  for (const b of BEREICHE) rechte[b] = standardStufe(rolle, b);
  const lage: Rechtelage = { rolleSchluessel: rolle, rechte, bereiche: null };
  return sichtbareBereiche(lage);
}

describe("Suche: Vereinfachen", () => {
  it("ignoriert Groß/Klein und Umlaute", () => {
    expect(vereinfachen("Förderungen & Fristen")).toBe("foerderungen & fristen");
    expect(vereinfachen("  MIA ")).toBe("mia");
    expect(vereinfachen("Straße")).toBe("strasse");
  });
});

describe("Suche: Seiten", () => {
  it("findet „team“ für den Owner", () => {
    const namen = seitenSuchen("team", sichtbarFuer("owner")).map((t) => t.name);
    expect(namen).toContain("Team & Zugänge");
  });

  it("findet Seiten ohne Umlaut: „foerderungen“ → Förderungen & Fristen", () => {
    expect(seitenSuchen("foerderungen", sichtbarFuer("owner")).map((t) => t.name)).toEqual(["Förderungen & Fristen"]);
  });

  it("zeigt Seiten ohne Recht nicht: Sarah (Extern) findet weder Team noch Chat", () => {
    const sarah = sichtbarFuer("extern");
    expect(seitenSuchen("team", sarah).map((t) => t.name)).not.toContain("Team & Zugänge");
    expect(seitenSuchen("chat", sarah)).toEqual([]);
    expect(seitenSuchen("", sarah).map((t) => t.name)).toEqual(["Social Media", "Marken-Ordner", "Mein Konto"]);
  });

  it("Mia (Social Media) findet kein Prepped-Nutzer", () => {
    expect(seitenSuchen("nutzer", sichtbarFuer("social"))).toEqual([]);
  });

  it("nennt bei noch nicht gebauten Seiten die Etappe", () => {
    // Seit Etappe 11 gibt es alle Seiten des Menüs; noch nicht gebaute würden „Kommt in Etappe N“ zeigen (lib/menue.ts, bereit = false)
    expect(seitenSuchen("verbinden", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    // Etappe 10 ist fertig: auch Releases und Wochenbericht sind Seiten
    expect(seitenSuchen("releases", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    expect(seitenSuchen("wochenbericht", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    expect(seitenSuchen("wissen", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    // Meldungen seit Etappe 8, Postfach gibt es seit Etappe 7, Kalender seit Etappe 5, Chat seit Etappe 3
    expect(seitenSuchen("postfach", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    expect(seitenSuchen("kalender", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    expect(seitenSuchen("chat", sichtbarFuer("owner"))[0]?.wo).toBe("Seite");
    expect(seitenSuchen("team", sichtbarFuer("owner")).find((t) => t.name === "Team & Zugänge")?.wo).toBe("Seite");
  });

  it("begrenzt die Zahl der Treffer", () => {
    expect(seitenSuchen("", sichtbarFuer("owner"), 5)).toHaveLength(5);
  });

  it("findet nichts bei Unsinn", () => {
    expect(seitenSuchen("xyzxyz", sichtbarFuer("owner"))).toEqual([]);
  });
});

describe("Suche: LIKE-Muster", () => {
  it("macht % und _ unschädlich (kein „alles finden“ durch Sonderzeichen)", () => {
    expect(likeMuster("100%")).toBe("%100\\%%");
    expect(likeMuster("a_b")).toBe("%a\\_b%");
    expect(likeMuster("\\")).toBe("%\\\\%");
  });
});
