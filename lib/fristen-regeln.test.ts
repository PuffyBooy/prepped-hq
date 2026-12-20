import { describe, expect, it } from "vitest";
import { standardStufe, STANDARD_ROLLEN, darfRegel } from "@/lib/rechte-regeln";
import { antragAendernEingabe, antragNeuEingabe, antragStatusEingabe, fristNeuEingabe } from "@/lib/fristen-schemas";
import {
  ANTRAG_STATUS, bisText, datumDe, datumMitTag, erinnerungsText, erlaubteUebergaenge, faelligeErinnerung, fortschritt, imLeistenFenster,
  nachMonat, seitenSatz, tageBis, uebergangErlaubt, erinnernErlaubt, istUeberfaellig,
} from "@/lib/fristen-regeln";

const frist = (datum: string, erinnernTage: number[] = [7, 1], erledigt = false) => ({ datum, erinnernTage, erledigt });

describe("Fristen: Erinnerung 7 und 1 Tag vorher", () => {
  it("meldet 7 Tage vorher genau einmal die 7-Tage-Erinnerung", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-16", [])).toEqual({ senden: 7, markieren: [7] });
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-16", [7])).toEqual({ senden: null, markieren: [] });
  });

  it("davor ist noch nichts fällig", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-15", [])).toEqual({ senden: null, markieren: [] });
  });

  it("meldet 1 Tag vorher die 1-Tage-Erinnerung, auch wenn die 7-Tage-Erinnerung schon kam", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-22", [7])).toEqual({ senden: 1, markieren: [1] });
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-22", [7, 1])).toEqual({ senden: null, markieren: [] });
  });

  it("holt verpasste Erinnerungen nach (Worker war aus): zwischen 7 und 1 Tagen kommt die 7-Tage-Erinnerung später", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-19", [])).toEqual({ senden: 7, markieren: [7] });
  });

  it("schickt nie zwei Meldungen gleichzeitig: bei einer sehr kurzfristigen Frist nur die letzte, die erste gilt als erledigt", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-22", [])).toEqual({ senden: 1, markieren: [7, 1] });
    // am Tag selbst genauso
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-23", [])).toEqual({ senden: 1, markieren: [7, 1] });
  });

  it("erinnert nicht mehr, wenn die Frist vorbei oder erledigt ist", () => {
    expect(faelligeErinnerung(frist("2026-12-23"), "2026-12-24", [])).toEqual({ senden: null, markieren: [] });
    expect(faelligeErinnerung(frist("2026-12-23", [7, 1], true), "2026-12-22", [])).toEqual({ senden: null, markieren: [] });
  });

  it("respektiert abgewählte Erinnerungen und doppelte Einträge", () => {
    expect(faelligeErinnerung(frist("2026-12-23", [1]), "2026-12-16", [])).toEqual({ senden: null, markieren: [] });
    expect(faelligeErinnerung(frist("2026-12-23", [7, 7]), "2026-12-16", [])).toEqual({ senden: 7, markieren: [7] });
    expect(faelligeErinnerung(frist("2026-12-23", []), "2026-12-22", [])).toEqual({ senden: null, markieren: [] });
  });

  it("rechnet über Monats- und Jahreswechsel richtig", () => {
    expect(faelligeErinnerung(frist("2027-01-03"), "2026-12-27", [])).toEqual({ senden: 7, markieren: [7] });
    expect(faelligeErinnerung(frist("2027-01-03"), "2026-12-26", [])).toEqual({ senden: null, markieren: [] });
  });

  it("Erinnerungen kommen nicht in der Nacht", () => {
    expect(erinnernErlaubt(3)).toBe(false);
    expect(erinnernErlaubt(7)).toBe(true);
  });

  it("der Text nennt Wann, Datum und Titel", () => {
    expect(erinnerungsText({ titel: "Antwort an aws", datum: "2026-12-23" }, "2026-12-16")).toBe("Frist in 7 Tagen (Mi 23.12.): Antwort an aws");
    expect(erinnerungsText({ titel: "Antwort", datum: "2026-12-23", zusatz: "Programm A" }, "2026-12-22")).toBe("Frist morgen (Mi 23.12.): Antwort · Programm A");
    expect(erinnerungsText({ titel: "X", datum: "2026-12-23" }, "2026-12-23")).toContain("heute");
  });
});

describe("Fristen: Tage und 90-Tage-Leiste", () => {
  it("zählt Tage über Monatsgrenzen und Sommerzeit hinweg", () => {
    expect(tageBis("2026-12-16", "2027-03-16")).toBe(90);
    expect(tageBis("2027-03-20", "2027-03-31")).toBe(11); // Zeitumstellung am 28.3.
    expect(tageBis("2026-12-16", "2026-12-15")).toBe(-1);
  });

  it("zeigt die Frist im Fenster von heute bis heute + 90 Tage", () => {
    expect(imLeistenFenster("2026-12-16", "2026-12-16")).toBe(true);
    expect(imLeistenFenster("2027-03-16", "2026-12-16")).toBe(true);
    expect(imLeistenFenster("2027-03-17", "2026-12-16")).toBe(false);
    expect(imLeistenFenster("2026-12-15", "2026-12-16")).toBe(false);
  });

  it("sagt in Worten, wie weit eine Frist ist", () => {
    expect(bisText("2026-12-16", "2026-12-16")).toBe("heute");
    expect(bisText("2026-12-17", "2026-12-16")).toBe("morgen");
    expect(bisText("2026-12-23", "2026-12-16")).toBe("in 7 Tagen");
    expect(bisText("2026-12-15", "2026-12-16")).toBe("gestern vorbei");
    expect(bisText("2026-12-10", "2026-12-16")).toBe("vor 6 Tagen vorbei");
  });

  it("überfällig = offen und vor heute", () => {
    expect(istUeberfaellig({ datum: "2026-12-15", erledigt: false }, "2026-12-16")).toBe(true);
    expect(istUeberfaellig({ datum: "2026-12-15", erledigt: true }, "2026-12-16")).toBe(false);
    expect(istUeberfaellig({ datum: "2026-12-16", erledigt: false }, "2026-12-16")).toBe(false);
  });

  it("gruppiert nach Monat in Datumsreihenfolge und schreibt Jänner österreichisch", () => {
    const g = nachMonat([{ datum: "2027-01-15" }, { datum: "2026-12-18" }, { datum: "2027-01-02" }]);
    expect(g.map((m) => [m.name, m.fristen.length])).toEqual([["Dezember 2026", 1], ["Jänner 2027", 2]]);
    expect(g[1]?.fristen.map((f) => f.datum)).toEqual(["2027-01-02", "2027-01-15"]);
  });

  it("formatiert Datum und Satz unter der Überschrift", () => {
    expect(datumDe("2026-12-18")).toBe("18.12.2026");
    expect(datumMitTag("2026-12-18")).toBe("Fr 18.12.");
    expect(seitenSatz(0, 2, 1)).toBe("2 Fristen sind überfällig.");
    expect(seitenSatz(1, 0, 3)).toBe("1 Frist ist in den nächsten 7 Tagen fällig.");
    expect(seitenSatz(0, 0, 2)).toBe("2 Anträge sind in Arbeit.");
    expect(seitenSatz(0, 0, 0)).toBe("Keine Frist in den nächsten 7 Tagen.");
  });
});

describe("Anträge: Status und Unterlagen", () => {
  it("erlaubt den normalen Weg vorwärts", () => {
    expect(uebergangErlaubt("idee", "in_arbeit")).toBe(true);
    expect(uebergangErlaubt("in_arbeit", "eingereicht")).toBe(true);
    expect(uebergangErlaubt("eingereicht", "zusage")).toBe(true);
    expect(uebergangErlaubt("eingereicht", "absage")).toBe(true);
  });

  it("verbietet Sprünge: eine Idee wird nie direkt eingereicht oder entschieden", () => {
    expect(uebergangErlaubt("idee", "eingereicht")).toBe(false);
    expect(uebergangErlaubt("idee", "zusage")).toBe(false);
    expect(uebergangErlaubt("in_arbeit", "zusage")).toBe(false);
    expect(uebergangErlaubt("in_arbeit", "absage")).toBe(false);
    expect(uebergangErlaubt("zusage", "absage")).toBe(false);
    expect(uebergangErlaubt("absage", "idee")).toBe(false);
  });

  it("erlaubt Korrekturen und einen neuen Anlauf nach einer Absage", () => {
    expect(uebergangErlaubt("in_arbeit", "idee")).toBe(true);
    expect(uebergangErlaubt("eingereicht", "in_arbeit")).toBe(true);
    expect(uebergangErlaubt("zusage", "eingereicht")).toBe(true);
    expect(uebergangErlaubt("absage", "in_arbeit")).toBe(true);
  });

  it("kein Status führt zu sich selbst, und jeder hat einen Weg weiter", () => {
    for (const s of ANTRAG_STATUS) {
      expect(erlaubteUebergaenge(s)).not.toContain(s);
      expect(erlaubteUebergaenge(s).length).toBeGreaterThan(0);
    }
  });

  it("rechnet den Fortschritt der Unterlagen", () => {
    expect(fortschritt([])).toEqual({ ok: 0, gesamt: 0, prozent: 0 });
    expect(fortschritt([{ ok: true }, { ok: false }, { ok: true }])).toEqual({ ok: 2, gesamt: 3, prozent: 67 });
  });
});

describe("Förderungen & Fristen: Rechte je Rolle (Standard-Matrix)", () => {
  it("nur Owner und Admin dürfen den Bereich sehen und ändern, alle anderen nichts", () => {
    const stufen = Object.fromEntries(STANDARD_ROLLEN.map((r) => [r.schluessel, standardStufe(r.schluessel, "foerderungen")]));
    expect(stufen).toEqual({ owner: "voll", admin: "voll", entwicklung: "keins", social: "keins", support: "keins", extern: "keins", lesen: "keins" });
  });

  it("Lesen und Schreiben sind getrennte Stufen", () => {
    const lesen = { rolleSchluessel: "x", rechte: { foerderungen: "lesen" as const }, bereiche: null };
    expect(darfRegel(lesen, "foerderungen", "lesen")).toBe(true);
    expect(darfRegel(lesen, "foerderungen", "schreiben")).toBe(false);
  });
});

describe("Förderungen & Fristen: Eingabe-Prüfung (zod)", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it("nimmt nur bekannte Status an", () => {
    expect(antragStatusEingabe.safeParse({ id, status: "zusage" }).success).toBe(true);
    expect(antragStatusEingabe.safeParse({ id, status: "verworfen" }).success).toBe(false);
    expect(antragStatusEingabe.safeParse({ id: "x", status: "idee" }).success).toBe(false);
  });

  it("verlangt Namen und echte Daten", () => {
    expect(antragNeuEingabe.safeParse({ programm: "   " }).success).toBe(false);
    expect(antragNeuEingabe.safeParse({ programm: "Test", fristDatum: "2026-02-30" }).success).toBe(false);
    expect(antragNeuEingabe.safeParse({ programm: "Test", fristDatum: "2026-13-45" }).success).toBe(false);
    expect(antragNeuEingabe.safeParse({ programm: "Test", fristDatum: "2026-12-18", status: "eingereicht" }).success).toBe(false);
    expect(antragNeuEingabe.safeParse({ programm: "Test", fristDatum: "2026-12-18", status: "in_arbeit" }).success).toBe(true);
    expect(fristNeuEingabe.safeParse({ titel: "Abgabe", datum: "18.12.2026" }).success).toBe(false);
    expect(fristNeuEingabe.safeParse({ titel: "Abgabe", datum: "2026-12-18" }).success).toBe(true);
  });

  it("begrenzt Längen und Listen", () => {
    expect(antragAendernEingabe.safeParse({ id, notizen: "x".repeat(5001) }).success).toBe(false);
    expect(antragAendernEingabe.safeParse({ id, unterlagen: Array.from({ length: 31 }, () => ({ t: "a", ok: false })) }).success).toBe(false);
    expect(antragAendernEingabe.safeParse({ id, erinnernTage: [7, 1], fristDatum: null }).success).toBe(true);
    expect(antragAendernEingabe.safeParse({ id, erinnernTage: [-1] }).success).toBe(false);
  });
});
