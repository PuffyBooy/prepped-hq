import { describe, expect, it } from "vitest";
import { entwurfLesen } from "@/lib/aufgaben-entwurf";
import { datumAus, fristText, istUeberfaellig, naechsterStatus, nummerAus, tageDazu, titelAusNachricht } from "@/lib/aufgaben-regeln";

// 16.12.2026 ist ein Mittwoch (so auch im Entwurf)
const HEUTE = "2026-12-16";

describe("Aufgaben: Datum aus Worten", () => {
  it("heute, morgen, übermorgen", () => {
    expect(datumAus("heute", HEUTE)).toBe("2026-12-16");
    expect(datumAus("morgen", HEUTE)).toBe("2026-12-17");
    expect(datumAus("übermorgen", HEUTE)).toBe("2026-12-18");
  });
  it("Wochentag = der nächste, nie heute", () => {
    expect(datumAus("Freitag", HEUTE)).toBe("2026-12-18");
    expect(datumAus("fr", HEUTE)).toBe("2026-12-18");
    expect(datumAus("Mittwoch", HEUTE)).toBe("2026-12-23");
    expect(datumAus("montag", HEUTE)).toBe("2026-12-21");
    expect(datumAus("Fr.", HEUTE)).toBe("2026-12-18");
  });
  it("Tag.Monat. ohne Jahr: das nächste Mal, mit Jahr genau", () => {
    expect(datumAus("18.12.", HEUTE)).toBe("2026-12-18");
    expect(datumAus("15.1.", HEUTE)).toBe("2027-01-15");
    expect(datumAus("16.12.", HEUTE)).toBe("2026-12-16");
    expect(datumAus("15.12.", HEUTE)).toBe("2027-12-15");
    expect(datumAus("1.3.2028", HEUTE)).toBe("2028-03-01");
  });
  it("erfundene Tage und Unsinn werden nicht erkannt", () => {
    expect(datumAus("31.2.", HEUTE)).toBeNull();
    expect(datumAus("32.1.", HEUTE)).toBeNull();
    expect(datumAus("13.13.", HEUTE)).toBeNull();
    expect(datumAus("irgendwann", HEUTE)).toBeNull();
    expect(datumAus("m", HEUTE)).toBeNull();
    expect(datumAus("", HEUTE)).toBeNull();
  });
  it("Jahreswechsel und Schaltjahr", () => {
    expect(tageDazu("2026-12-31", 1)).toBe("2027-01-01");
    expect(datumAus("29.2.", "2027-12-01")).toBe("2028-02-29");
    expect(datumAus("29.2.2027", HEUTE)).toBeNull();
  });
});

describe("Aufgaben: Anzeige und Status", () => {
  it("Fristtexte wie im Entwurf", () => {
    expect(fristText(null, HEUTE)).toBe("ohne Datum");
    expect(fristText("2026-12-16", HEUTE)).toBe("heute");
    expect(fristText("2026-12-17", HEUTE)).toBe("morgen");
    expect(fristText("2026-12-14", HEUTE)).toBe("überfällig seit Mo");
    expect(fristText("2026-12-14", HEUTE, false)).toBe("Mo 14.12.");
    expect(fristText("2027-01-15", HEUTE)).toBe("Fr 15.1.");
  });
  it("überfällig nur, wenn offen und die Frist vorbei ist", () => {
    expect(istUeberfaellig({ status: "geplant", frist: "2026-12-15" }, HEUTE)).toBe(true);
    expect(istUeberfaellig({ status: "erledigt", frist: "2026-12-15" }, HEUTE)).toBe(false);
    expect(istUeberfaellig({ status: "geplant", frist: HEUTE }, HEUTE)).toBe(false);
    expect(istUeberfaellig({ status: "geplant", frist: null }, HEUTE)).toBe(false);
  });
  it("Weiter-Knopf: nächste Spalte, Erledigt geht zurück nach Review", () => {
    expect(naechsterStatus("eingang")).toBe("geplant");
    expect(naechsterStatus("review")).toBe("erledigt");
    expect(naechsterStatus("erledigt")).toBe("review");
  });
  it("PRE-Nummer erkennen", () => {
    expect(nummerAus("PRE-138")).toBe(138);
    expect(nummerAus("pre-7")).toBe(7);
    expect(nummerAus(" 150 ")).toBe(150);
    expect(nummerAus("PRE-")).toBeNull();
    expect(nummerAus("Bug 12")).toBeNull();
  });
  it("Titel aus einer Chat-Nachricht: ohne @-Namen, gekürzt", () => {
    expect(titelAusNachricht("@Alex hast du um 10:30 kurz Zeit?")).toBe("hast du um 10:30 kurz Zeit?");
    expect(titelAusNachricht("support@prepped.at antworten")).toBe("support@prepped.at antworten");
    const lang = titelAusNachricht("x".repeat(100));
    expect(lang).toHaveLength(70);
    expect(lang.endsWith("…")).toBe(true);
  });
});

describe("Aufgaben: Eingabezeile", () => {
  const personen = [{ id: "a", name: "Alex Hoebe" }, { id: "m", name: "Mia Berger" }, { id: "m2", name: "Mia Huber" }, { id: "j", name: "Jonas Leitner" }];
  const projekte = [{ id: "p1", name: "Matura 2027" }, { id: "p2", name: "Prepped Mobile Experience" }, { id: "p3", name: "Prepped HQ" }];

  it("erkennt @person, #projekt und bis <Datum> und lässt den Titel übrig", () => {
    const e = entwurfLesen("Landingpage-Texte schreiben @Jonas #matura-2027 bis Freitag", HEUTE, personen, projekte);
    expect(e).toEqual({ titel: "Landingpage-Texte schreiben", person: "j", projekt: "p1", frist: "2026-12-18" });
  });
  it("ohne Besonderheiten bleibt alles Titel", () => {
    expect(entwurfLesen("Buffer verbinden", HEUTE, personen, projekte)).toEqual({ titel: "Buffer verbinden", person: null, projekt: null, frist: null });
  });
  it("zwei gleiche Vornamen: nichts raten, @Mia bleibt im Titel", () => {
    const e = entwurfLesen("Report @Mia prüfen", HEUTE, personen, projekte);
    expect(e.person).toBeNull();
    expect(e.titel).toBe("Report @Mia prüfen");
  });
  it("unbekannte Person und unbekanntes Datum bleiben im Titel", () => {
    const e = entwurfLesen("Fragen @Niemand klären bis irgendwann", HEUTE, personen, projekte);
    expect(e).toEqual({ titel: "Fragen @Niemand klären bis irgendwann", person: null, projekt: null, frist: null });
  });
  it("Projekt auch am Namensanfang, wenn eindeutig; mehrdeutig nicht", () => {
    expect(entwurfLesen("Test #matura", HEUTE, personen, projekte).projekt).toBe("p1");
    expect(entwurfLesen("Test #prepped", HEUTE, personen, projekte).projekt).toBeNull();
    expect(entwurfLesen("Test #prepped-hq", HEUTE, personen, projekte).projekt).toBe("p3");
  });
  it("E-Mail-Adressen sind keine Person, ein Datum wie 15.1. geht", () => {
    const e = entwurfLesen("Mail an support@prepped.at bis 15.1.", HEUTE, personen, projekte);
    expect(e).toMatchObject({ titel: "Mail an support@prepped.at", frist: "2027-01-15", person: null });
  });
  it("nur Steuerzeichen ergibt einen leeren Titel (der Server lehnt ihn ab)", () => {
    expect(entwurfLesen("@Jonas bis morgen", HEUTE, personen, projekte).titel).toBe("");
  });
});
