import { describe, expect, it } from "vitest";
import { aktionEingabeSchema, datenschutzSchema, kennzahlenSchema, kiKostenSchema, kontenSchema, kontoDetailSchema, nutzungBereinigen, PFADE, serverSchema } from "@/lib/prepped-vertrag";
import { BEISPIELE } from "@/lib/db/seed-prepped";
import { DATENSCHUTZ, KENNZAHLEN, KI_KOSTEN, KONTO, KONTO_U14, NUTZUNG, SERVER } from "@/test/prepped-mock";

describe("Vertrag HQ ⇄ Prepped (lib/prepped-vertrag.ts)", () => {
  it("nimmt die Beispielantworten aus dem Mock an (so soll Prepped antworten)", () => {
    expect(kennzahlenSchema.safeParse(KENNZAHLEN).success).toBe(true);
    expect(kiKostenSchema.safeParse(KI_KOSTEN).success).toBe(true);
    expect(serverSchema.safeParse(SERVER).success).toBe(true);
    expect(datenschutzSchema.safeParse(DATENSCHUTZ).success).toBe(true);
    expect(kontenSchema.safeParse({ gesamt: 2, seite: 1, proSeite: 50, konten: [KONTO, KONTO_U14] }).success).toBe(true);
    expect(kontoDetailSchema.safeParse({ ...KONTO, nutzung: NUTZUNG, notfallEinsichtAktiv: false }).success).toBe(true);
  });

  it("lehnt falsche Formen ab (Anteil über 1, negative Kosten, unbekannte Rolle, Zahl als Text)", () => {
    expect(kennzahlenSchema.safeParse({ ...KENNZAHLEN, retentionW4: 31 }).success).toBe(false);
    expect(kiKostenSchema.safeParse({ ...KI_KOSTEN, woche: { summe: -1, vorwoche: null } }).success).toBe(false);
    expect(kontoDetailSchema.safeParse({ ...KONTO, rolle: "hacker", nutzung: null, notfallEinsichtAktiv: false }).success).toBe(false);
    expect(kennzahlenSchema.safeParse({ ...KENNZAHLEN, konten: { ...KENNZAHLEN.konten, gesamt: "2900" } }).success).toBe(false);
  });

  it("verwirft Felder, die nicht im Vertrag stehen: keine Mail-Adresse, kein Tutor-Chat, keine Lerninhalte", () => {
    const p = kontoDetailSchema.parse({ ...KONTO, email: "schueler@example.at", tutorChat: ["Hallo"], lernseiten: [{ titel: "geheim" }], nutzung: NUTZUNG, notfallEinsichtAktiv: false });
    expect(Object.keys(p)).not.toContain("email");
    expect(JSON.stringify(p)).not.toMatch(/example\.at|Hallo|geheim/);
    const liste = kontenSchema.parse({ gesamt: 1, seite: 1, proSeite: 50, konten: [{ ...KONTO, email: "x@example.at" }] });
    expect(JSON.stringify(liste)).not.toContain("example.at");
  });

  it("Nutzungsdaten gibt es nur ab 14: bei „unter 14“ macht nutzungBereinigen sie zu null, auch wenn Prepped sie schickt", () => {
    const u14 = kontoDetailSchema.parse({ ...KONTO_U14, nutzung: NUTZUNG, notfallEinsichtAktiv: false });
    expect(nutzungBereinigen(u14).nutzung).toBeNull();
    const ab14 = kontoDetailSchema.parse({ ...KONTO, nutzung: NUTZUNG, notfallEinsichtAktiv: false });
    expect(nutzungBereinigen(ab14).nutzung).toEqual(NUTZUNG);
  });

  it("Aktions-Eingabe: Grund mindestens 10 Zeichen, Dauer 5 bis 120 Minuten", () => {
    expect(aktionEingabeSchema.safeParse({ kontoId: "k-1", grund: "zu kurz" }).success).toBe(false);
    expect(aktionEingabeSchema.safeParse({ kontoId: "k-1", grund: "Verdacht auf Missbrauch" }).success).toBe(true);
    expect(aktionEingabeSchema.safeParse({ kontoId: "k-1", dauerMin: 500 }).success).toBe(false);
    expect(aktionEingabeSchema.safeParse({ kontoId: "k-1", dauerMin: 4 }).success).toBe(false);
  });

  it("die Beispieldaten aus dem Seed halten den Vertrag ein (sonst würden die Seiten sie verwerfen)", () => {
    for (const [schluessel, wert] of Object.entries(BEISPIELE)) {
      const schema = schluessel.startsWith("kennzahlen:") ? kennzahlenSchema : kiKostenSchema;
      expect(schema.safeParse(wert).success, schluessel).toBe(true);
    }
  });

  it("Pfade liegen alle unter /api/intern/hq", () => {
    for (const p of [PFADE.kennzahlen, PFADE.kiKosten, PFADE.server, PFADE.konten, PFADE.konto("a/b"), PFADE.datenschutz, PFADE.aktion("sperren")]) expect(p.startsWith("/api/intern/hq/")).toBe(true);
    expect(PFADE.konto("a/b")).toBe("/api/intern/hq/konten/a%2Fb");
  });
});
