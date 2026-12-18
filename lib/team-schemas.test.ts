import { describe, expect, it } from "vitest";
import { datumZuEndeDesTages, einladungEingabe, kontoAusEinladung } from "@/lib/team-schemas";

describe("Ablaufdatum (Ende des Tages, Wiener Zeit)", () => {
  it("31.1.2027 endet im Winter um 23:59:59 MEZ (= 22:59:59 UTC)", () => {
    expect(datumZuEndeDesTages("2027-01-31").toISOString()).toBe("2027-01-31T22:59:59.000Z");
  });

  it("im Sommer gilt MESZ (= 21:59:59 UTC)", () => {
    expect(datumZuEndeDesTages("2027-07-15").toISOString()).toBe("2027-07-15T21:59:59.000Z");
  });
});

describe("Eingabe Einladung", () => {
  const rolleId = "11111111-1111-4111-8111-111111111111";

  it("nimmt eine gültige Einladung an und bringt die Mail in Kleinbuchstaben", () => {
    const e = einladungEingabe.parse({ mail: "  Sarah@Example.at ", rolleId, bereiche: ["social"], bis: "2027-01-31" });
    expect(e.mail).toBe("sarah@example.at");
    expect(e.bis).toBe("2027-01-31");
  });

  it("lehnt eine ungültige Mail ab", () => {
    expect(einladungEingabe.safeParse({ mail: "keine-mail", rolleId }).success).toBe(false);
  });

  it("lehnt unbekannte Bereiche ab (nichts außerhalb der Rechte-Matrix)", () => {
    expect(einladungEingabe.safeParse({ mail: "a@b.at", rolleId, bereiche: ["gibt-es-nicht"] }).success).toBe(false);
  });

  it("lehnt eine Rolle ab, die keine UUID ist", () => {
    expect(einladungEingabe.safeParse({ mail: "a@b.at", rolleId: "owner" }).success).toBe(false);
  });
});

describe("Eingabe Konto aus Einladung", () => {
  const ok = { token: "x".repeat(43), name: "Mia Berger", passwort: "ein-langes-passwort", datenschutzGelesen: true as const };

  it("nimmt gültige Angaben an", () => {
    expect(kontoAusEinladung.safeParse(ok).success).toBe(true);
  });

  it("verlangt mindestens 12 Zeichen Passwort", () => {
    const r = kontoAusEinladung.safeParse({ ...ok, passwort: "kurz" });
    expect(r.success).toBe(false);
  });

  it("verlangt das Häkchen bei den Datenschutzhinweisen", () => {
    expect(kontoAusEinladung.safeParse({ ...ok, datenschutzGelesen: false }).success).toBe(false);
  });
});
