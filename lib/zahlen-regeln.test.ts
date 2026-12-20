import { describe, expect, it } from "vitest";
import {
  budgetAlarme, budgetStand, dsFristAm, dsFristStufe, dsFristText, einsichtAktiv, euro, kontoAktionErlaubt, prozentText, tageslimitAlarme, trendText,
} from "@/lib/zahlen-regeln";

describe("KI-Budget und Alarme", () => {
  it("Stufen: im Rahmen, Warnschwelle, überschritten (Grenzen genau)", () => {
    expect(budgetStand(47.9, 60, 80)).toMatchObject({ stufe: "ok" });
    expect(budgetStand(48, 60, 80)).toMatchObject({ stufe: "warnung" });
    expect(budgetStand(59.99, 60, 80).stufe).toBe("warnung");
    expect(budgetStand(60, 60, 80).stufe).toBe("ueberschritten");
    expect(budgetStand(10, 0, 80).stufe).toBe("ok");
  });

  it("Tageslimit: nur Funktionen mit Limit, bei Erreichen oder darüber; ohne Limit nie", () => {
    const heute = { erklaerung: 5, uebung: 1, frei: 99 };
    expect(tageslimitAlarme(heute, { erklaerung: 5, uebung: 2 })).toEqual([{ funktion: "erklaerung", kosten: 5, limit: 5 }]);
    expect(tageslimitAlarme(heute, { frei: 0 })).toEqual([]);
  });

  it("budgetAlarme: ein Alarm je Zustand mit festem Merkzettel (Schlüssel + Wiener Tag)", () => {
    const jetzt = new Date("2026-12-20T10:00:00Z");
    const ein = { wocheSumme: 50, heute: { erklaerung: 6 }, budget: 60, warnschwelle: 80, limits: { erklaerung: 5 }, namen: { erklaerung: "Erklärung" } };
    const a = budgetAlarme(ein, jetzt);
    expect(a.map((x) => x.schluessel)).toEqual(["ki-woche-warnung", "ki-tag:erklaerung"]);
    expect(a.every((x) => x.zeitraum === "2026-12-20")).toBe(true);
    expect(a[0]!.text).toContain("83 %");
    expect(a[1]!.text).toContain("Erklärung");
    expect(budgetAlarme({ ...ein, wocheSumme: 61 }, jetzt)[0]!.schluessel).toBe("ki-woche-ueber");
    expect(budgetAlarme({ ...ein, wocheSumme: 10, heute: {} }, jetzt)).toEqual([]);
  });
});

describe("Datenschutz-Anfragen: 30 Tage", () => {
  it("Frist = Wiener Tag des Eingangs + 30 Tage (auch um Mitternacht)", () => {
    expect(dsFristAm("2026-12-01T09:00:00Z")).toBe("2026-12-31");
    expect(dsFristAm("2026-11-30T23:30:00Z")).toBe("2026-12-31"); // 00:30 Uhr in Wien am 1.12.
    expect(dsFristAm("2027-01-15T12:00:00Z")).toBe("2027-02-14");
  });

  it("Stufen: ok, bald (7 Tage), überfällig, erledigt", () => {
    expect(dsFristStufe("2026-12-31", false, "2026-12-20")).toEqual({ stufe: "ok", tage: 11 });
    expect(dsFristStufe("2026-12-27", false, "2026-12-20").stufe).toBe("bald");
    expect(dsFristStufe("2026-12-20", false, "2026-12-20").stufe).toBe("bald");
    expect(dsFristStufe("2026-12-19", false, "2026-12-20")).toEqual({ stufe: "ueberfaellig", tage: -1 });
    expect(dsFristStufe("2026-12-01", true, "2026-12-20").stufe).toBe("erledigt");
    expect(dsFristText("ueberfaellig", -3)).toBe("3 Tage überfällig");
    expect(dsFristText("bald", 0)).toBe("heute fällig");
    expect(dsFristText("ok", 11)).toBe("in 11 Tagen fällig");
  });
});

describe("Rechte für Konto-Aktionen und Notfall-Einsicht", () => {
  it("Passwort-Link darf, wer „Nutzer“ voll hat; sperren, entsperren und Tutor-Limit nur der Owner", () => {
    expect(kontoAktionErlaubt("passwort-link", false, true)).toBe(true);
    for (const a of ["sperren", "entsperren", "tutor-limit"] as const) {
      expect(kontoAktionErlaubt(a, false, true)).toBe(false);
      expect(kontoAktionErlaubt(a, true, true)).toBe(true);
    }
    expect(kontoAktionErlaubt("passwort-link", true, false)).toBe(false);
  });

  it("Einsicht ist aktiv, bis sie abläuft oder beendet wird", () => {
    const jetzt = new Date("2026-12-20T10:00:00Z");
    expect(einsichtAktiv({ bis: new Date("2026-12-20T10:30:00Z"), beendetAm: null }, jetzt)).toBe(true);
    expect(einsichtAktiv({ bis: new Date("2026-12-20T10:00:00Z"), beendetAm: null }, jetzt)).toBe(false);
    expect(einsichtAktiv({ bis: new Date("2026-12-20T10:30:00Z"), beendetAm: jetzt }, jetzt)).toBe(false);
  });
});

describe("Anzeige", () => {
  it("formatiert Euro, Prozent und Trend auf Deutsch", () => {
    expect(euro(38.2).replace(/\s/g, " ")).toBe("38,20 €");
    expect(prozentText(0.31)).toBe("31 %");
    expect(trendText(0.31)).toBe("+31 %");
    expect(trendText(-0.08)).toBe("−8 %");
    expect(trendText(null)).toBe("–");
  });
});
