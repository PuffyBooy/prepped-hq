import { describe, expect, it } from "vitest";
import {
  blockLage, feiertag, istSchultag, kalenderwoche, liegtAm, monatsRaster, montagVon, seitenSatz, spaltenAnordnen, tagVon, tageZwischen,
  ueberschneidetSchule, uhrVon, vorkommen, wienerZeit, wochentag, wochenTage,
} from "@/lib/kalender-regeln";

const z = (tag: string, uhr: string) => wienerZeit(tag, uhr);

describe("Wiener Zeit", () => {
  it("rechnet Winter- und Sommerzeit richtig um", () => {
    expect(z("2026-12-16", "18:00").toISOString()).toBe("2026-12-16T17:00:00.000Z");
    expect(z("2026-07-01", "09:00").toISOString()).toBe("2026-07-01T07:00:00.000Z");
  });

  it("kommt mit der Zeitumstellung zurecht", () => {
    // 29.3.2026: 02:00 → 03:00 (Sommerzeit beginnt)
    expect(z("2026-03-29", "00:00").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(z("2026-03-30", "00:00").toISOString()).toBe("2026-03-29T22:00:00.000Z");
    // 25.10.2026: 03:00 → 02:00 (Winterzeit beginnt)
    expect(z("2026-10-26", "00:00").toISOString()).toBe("2026-10-25T23:00:00.000Z");
  });

  it("macht aus einem Zeitpunkt wieder Tag und Uhrzeit (Wiener Zeit)", () => {
    const d = new Date("2026-12-16T23:30:00Z");
    expect([tagVon(d), uhrVon(d)]).toEqual(["2026-12-17", "00:30"]);
    expect(tagVon(z("2026-12-16", "00:00"))).toBe("2026-12-16");
  });

  it("kennt Wochentag, Woche und Kalenderwoche", () => {
    expect(wochentag("2026-12-16")).toBe(2); // Mittwoch
    expect(montagVon("2026-12-20")).toBe("2026-12-14");
    expect(wochenTage("2026-12-16")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(kalenderwoche("2026-12-16")).toBe(51);
    expect(kalenderwoche("2027-01-01")).toBe(53);
    expect(kalenderwoche("2027-01-04")).toBe(1);
    expect(tageZwischen("2026-12-14", "2027-01-04")).toBe(21);
  });

  it("baut das Monatsraster aus vollen Wochen", () => {
    const r = monatsRaster(2026, 12);
    expect(r[0]).toBe("2026-11-30");
    expect(r[r.length - 1]).toBe("2027-01-03");
    expect(r.length % 7).toBe(0);
    expect(monatsRaster(2027, 2)).toHaveLength(28); // Feb 2027 beginnt am Montag und hat 28 Tage
  });
});

describe("Feiertage und Schulzeit", () => {
  it("kennt feste und bewegliche Feiertage in Österreich", () => {
    expect(feiertag("2026-12-08")).toBe("Mariä Empfängnis");
    expect(feiertag("2027-01-01")).toBe("Neujahr");
    expect(feiertag("2026-04-06")).toBe("Ostermontag");
    expect(feiertag("2027-03-29")).toBe("Ostermontag");
    expect(feiertag("2026-05-14")).toBe("Christi Himmelfahrt");
    expect(feiertag("2026-05-25")).toBe("Pfingstmontag");
    expect(feiertag("2026-06-04")).toBe("Fronleichnam");
    expect(feiertag("2026-12-16")).toBeNull();
  });

  it("Schule ist Mo–Fr, nicht am Wochenende und nicht an Feiertagen", () => {
    expect(istSchultag("2026-12-16")).toBe(true);
    expect(istSchultag("2026-12-19")).toBe(false);
    expect(istSchultag("2026-12-08")).toBe(false);
  });

  it("warnt bei Überschneidung mit der Schulzeit bis 17:00", () => {
    expect(ueberschneidetSchule(z("2026-12-16", "14:00"), z("2026-12-16", "15:00"), false)).toBe(true);
    expect(ueberschneidetSchule(z("2026-12-16", "16:30"), z("2026-12-16", "17:30"), false)).toBe(true);
    expect(ueberschneidetSchule(z("2026-12-16", "17:00"), z("2026-12-16", "18:00"), false)).toBe(false);
    expect(ueberschneidetSchule(z("2026-12-16", "08:00"), z("2026-12-16", "08:30"), false)).toBe(true);
    // Samstag, Feiertag, ganztägig: keine Schule
    expect(ueberschneidetSchule(z("2026-12-19", "10:00"), z("2026-12-19", "11:00"), false)).toBe(false);
    expect(ueberschneidetSchule(z("2026-12-08", "10:00"), z("2026-12-08", "11:00"), false)).toBe(false);
    expect(ueberschneidetSchule(z("2026-12-16", "00:00"), z("2026-12-17", "00:00"), true)).toBe(false);
  });

  it("prüft bei Terminen über mehrere Tage jeden Tag", () => {
    // Freitag 18:00 bis Montag 09:00: Montag liegt vor 17:00 → Überschneidung
    expect(ueberschneidetSchule(z("2026-12-18", "18:00"), z("2026-12-21", "09:00"), false)).toBe(true);
    // Freitag 18:00 bis Sonntag 12:00: nur Wochenende
    expect(ueberschneidetSchule(z("2026-12-18", "18:00"), z("2026-12-20", "12:00"), false)).toBe(false);
  });
});

describe("Wiederholung", () => {
  const woechentlich = { start: z("2026-12-14", "18:00"), ende: z("2026-12-14", "18:45"), ganztag: false, wiederholung: "woche" };

  it("ohne Wiederholung nur ein Vorkommen, und nur im Zeitraum", () => {
    const t = { start: z("2026-12-16", "10:00"), ende: z("2026-12-16", "11:00"), ganztag: false, wiederholung: "keine" };
    expect(vorkommen(t, z("2026-12-16", "00:00"), z("2026-12-17", "00:00"))).toHaveLength(1);
    expect(vorkommen(t, z("2026-12-17", "00:00"), z("2026-12-18", "00:00"))).toHaveLength(0);
    // endet genau zu Beginn des Zeitraums: nicht dabei
    expect(vorkommen(t, z("2026-12-16", "11:00"), z("2026-12-17", "00:00"))).toHaveLength(0);
  });

  it("wöchentlich: jeden Montag, auch in späteren Wochen, nie vor dem Start", () => {
    const v = vorkommen(woechentlich, z("2026-12-14", "00:00"), z("2027-01-05", "00:00"));
    expect(v.map((x) => tagVon(x.start))).toEqual(["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"]);
    expect(vorkommen(woechentlich, z("2026-12-01", "00:00"), z("2026-12-14", "00:00"))).toHaveLength(0);
    expect(vorkommen(woechentlich, z("2027-06-01", "00:00"), z("2027-06-08", "00:00"))).toHaveLength(1);
  });

  it("behält die Wiener Uhrzeit über die Zeitumstellung", () => {
    const t = { start: z("2026-10-19", "18:00"), ende: z("2026-10-19", "19:00"), ganztag: false, wiederholung: "woche" };
    const v = vorkommen(t, z("2026-10-19", "00:00"), z("2026-11-03", "00:00"));
    expect(v.map((x) => uhrVon(x.start))).toEqual(["18:00", "18:00", "18:00"]);
    expect(v[0]?.start.toISOString()).toBe("2026-10-19T16:00:00.000Z");
    expect(v[2]?.start.toISOString()).toBe("2026-11-02T17:00:00.000Z");
    expect((v[2]?.ende.getTime() ?? 0) - (v[2]?.start.getTime() ?? 0)).toBe(3_600_000);
  });

  it("monatlich: gleicher Tag im Monat, Monate ohne diesen Tag fallen aus", () => {
    const t = { start: z("2026-10-31", "09:00"), ende: z("2026-10-31", "10:00"), ganztag: false, wiederholung: "monat" };
    const v = vorkommen(t, z("2026-11-01", "00:00"), z("2027-03-02", "00:00"));
    expect(v.map((x) => tagVon(x.start))).toEqual(["2026-12-31", "2027-01-31"]);
  });

  it("ganztägige Wiederholung behält die Länge in Tagen", () => {
    const t = { start: z("2026-12-14", "00:00"), ende: z("2026-12-16", "00:00"), ganztag: true, wiederholung: "woche" };
    const v = vorkommen(t, z("2026-12-21", "00:00"), z("2026-12-22", "00:00"));
    expect(v).toHaveLength(1);
    expect(tagVon(v[0]?.start ?? new Date(0))).toBe("2026-12-21");
    expect(v[0]?.ende.toISOString()).toBe(z("2026-12-23", "00:00").toISOString());
  });
});

describe("Darstellung", () => {
  it("setzt Termine ins Stundenraster (7:00 bis 22:00, 44 px je Stunde)", () => {
    const e = { tagVon: "2026-12-16", tagBis: "2026-12-16", startUhr: "18:00", endeUhr: "19:00" };
    expect(blockLage(e, "2026-12-16")).toEqual({ oben: 484, hoehe: 44 });
    // Termin vor dem Raster wird abgeschnitten, aber bleibt sichtbar (Mindesthöhe)
    expect(blockLage({ ...e, startUhr: "06:00", endeUhr: "06:30" }, "2026-12-16").hoehe).toBeGreaterThanOrEqual(18);
    // mehrtägig: am zweiten Tag von 0:00 bis zum Ende
    const mehr = { tagVon: "2026-12-16", tagBis: "2026-12-17", startUhr: "20:00", endeUhr: "09:00" };
    expect(blockLage(mehr, "2026-12-17")).toEqual({ oben: 0, hoehe: 2 * 44 });
  });

  it("stellt sich überschneidende Termine nebeneinander", () => {
    expect(spaltenAnordnen([{ von: 0, bis: 60 }, { von: 30, bis: 90 }])).toEqual([{ spalte: 0, spalten: 2 }, { spalte: 1, spalten: 2 }]);
    expect(spaltenAnordnen([{ von: 0, bis: 60 }, { von: 60, bis: 90 }])).toEqual([{ spalte: 0, spalten: 1 }, { spalte: 0, spalten: 1 }]);
    const drei = spaltenAnordnen([{ von: 0, bis: 120 }, { von: 0, bis: 30 }, { von: 60, bis: 90 }]);
    expect(drei.map((x) => x.spalten)).toEqual([2, 2, 2]);
    expect(drei.map((x) => x.spalte)).toEqual([1, 0, 0]);
  });

  it("liegtAm gilt für mehrtägige Termine an jedem Tag", () => {
    const e = { tagVon: "2026-12-23", tagBis: "2027-01-06" };
    expect([liegtAm(e, "2026-12-22"), liegtAm(e, "2026-12-31"), liegtAm(e, "2027-01-06"), liegtAm(e, "2027-01-07")]).toEqual([false, true, true, false]);
  });

  it("formuliert den Satz unter der Überschrift", () => {
    expect(seitenSatz([], null)).toBe("Heute stehen keine Termine mehr an.");
    expect(seitenSatz([{ startUhr: "18:00", titel: "Story", ganztag: false }], { titel: "Datenschutz-Text", tag: "2026-12-22" })).toBe("Heute noch: 18:00 Story. Nächste Frist: Datenschutz-Text, Di 22.12.");
    const drei = ["a", "b", "c"].map((t, i) => ({ startUhr: `1${i}:00`, titel: t, ganztag: false }));
    expect(seitenSatz(drei, null)).toBe("Heute noch: 10:00 a, 11:00 b und 1 weitere.");
  });
});
