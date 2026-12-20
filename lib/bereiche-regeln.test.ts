import { describe, expect, it } from "vitest";
import { fristAlarm, fristStand, fristText, meldungenSortieren, meldungenSatz, seitText } from "@/lib/meldungen-regeln";
import {
  AKTIONEN_V2, aktionAntwortV2Schema, meldungenSchema, meldungEntscheidenEingabeSchema, schulAnfragenSchema, schulZugaengeSchema, schulZugangVerlaengernEingabeSchema,
  umfrageEingabeSchema, umfragenSchema, umfrageSchema, wuenscheSchema, wunschLiveEingabeSchema, UMFRAGE_REGELN, ZIELGRUPPEN,
} from "@/lib/prepped-vertrag";
import { fortschritt, kannBenachrichtigen, kannLive, naechsteZeitraeume, zeitraumName, zeitraumVon } from "@/lib/roadmap-regeln";
import { lizenzVerlaengern, monateDazu } from "@/lib/schulen-regeln";
import { statusWechselErlaubt, umfragePruefen, ruecklauf } from "@/lib/umfragen-regeln";
import { MELDUNGEN, SCHUL_ANFRAGEN, SCHUL_ZUGAENGE, UMFRAGEN, WUENSCHE } from "@/test/prepped-mock";

const T0 = new Date("2026-12-20T10:00:00Z");
const vor = (h: number) => new Date(T0.getTime() - h * 3_600_000);

describe("Meldungen: 24-Stunden-Frist", () => {
  it("ok bis 4 Stunden vor Fristende, dann „bald“, nach 24 Stunden überfällig, entschieden = erledigt", () => {
    expect(fristStand(vor(10), false, T0).stufe).toBe("ok");
    expect(fristStand(vor(19), false, T0).stufe).toBe("ok");
    expect(fristStand(vor(20), false, T0).stufe).toBe("bald");
    expect(fristStand(vor(23.9), false, T0).stufe).toBe("bald");
    expect(fristStand(vor(24.1), false, T0).stufe).toBe("ueberfaellig");
    expect(fristStand(vor(100), true, T0).stufe).toBe("erledigt");
  });
  it("Fristende ist genau Meldezeit + 24 Stunden, Text nennt Rest oder Überfälligkeit", () => {
    expect(fristStand(vor(5), false, T0).endeAm.toISOString()).toBe(new Date(vor(5).getTime() + 24 * 3_600_000).toISOString());
    expect(fristText(fristStand(vor(21), false, T0))).toBe("noch 3 Std 0 Min");
    expect(fristText(fristStand(vor(26), false, T0))).toBe("2 Std 0 Min überfällig");
    expect(fristText(fristStand(vor(30), true, T0))).toBe("entschieden");
  });
  it("Alarm: nur „bald“ und „überfällig“, je Meldung ein eigener Merkzettel", () => {
    expect(fristAlarm("M-1", "ok")).toBeNull();
    expect(fristAlarm("M-1", "erledigt")).toBeNull();
    expect(fristAlarm("M-1", "bald")?.schluessel).toBe("meldung-bald:M-1");
    expect(fristAlarm("M-1", "ueberfaellig")?.schluessel).toBe("meldung-ueber:M-1");
  });
  it("Reihenfolge: von der Vorprüfung gesperrte zuerst, dann die ältesten, Entschiedene zuletzt", () => {
    const l = meldungenSortieren([
      { id: "a", vorpruefungGesperrt: false, gemeldetAm: vor(2).toISOString(), status: "offen" as const },
      { id: "b", vorpruefungGesperrt: false, gemeldetAm: vor(9).toISOString(), status: "offen" as const },
      { id: "c", vorpruefungGesperrt: true, gemeldetAm: vor(1).toISOString(), status: "offen" as const },
      { id: "d", vorpruefungGesperrt: true, gemeldetAm: vor(50).toISOString(), status: "entschieden" as const },
    ]);
    expect(l.map((x) => x.id)).toEqual(["c", "b", "a", "d"]);
  });
  it("Texte", () => {
    expect(seitText(vor(5), T0)).toBe("5 Std");
    expect(seitText(vor(60), T0)).toBe("2 Tage");
    expect(meldungenSatz(0, null)).toBe("Keine offenen Meldungen.");
  });
});

describe("Schulen: Zugang verlängern (+6 Monate, höchstens bis 31.8.2028)", () => {
  it("rechnet am Monatsende richtig", () => {
    expect(monateDazu("2026-08-31", 6)).toBe("2027-02-28");
    expect(monateDazu("2027-08-31", 6)).toBe("2028-02-29");
    expect(monateDazu("2026-12-20", 6)).toBe("2027-06-20");
  });
  it("+6 Monate ab Lizenzende; abgelaufen oder ohne Datum ab heute", () => {
    expect(lizenzVerlaengern("2027-03-15", "2026-12-20")).toEqual({ moeglich: true, neu: "2027-09-15", gekappt: false });
    expect(lizenzVerlaengern("2026-06-01", "2026-12-20")).toEqual({ moeglich: true, neu: "2027-06-20", gekappt: false });
    expect(lizenzVerlaengern(null, "2026-12-20")).toEqual({ moeglich: true, neu: "2027-06-20", gekappt: false });
  });
  it("wird bei 31.8.2028 gekappt; ist das Maximum erreicht, geht es nicht", () => {
    expect(lizenzVerlaengern("2028-05-01", "2026-12-20")).toEqual({ moeglich: true, neu: "2028-08-31", gekappt: true });
    const r = lizenzVerlaengern("2028-08-31", "2026-12-20");
    expect(r.moeglich).toBe(false);
  });
});

describe("Roadmap & Wünsche", () => {
  it("Fortschritt kommt aus den Aufgaben, ohne Aufgaben gibt es keinen Prozentwert", () => {
    expect(fortschritt([])).toBeNull();
    expect(fortschritt(["erledigt", "in_arbeit", "erledigt", "eingang"])).toEqual({ prozent: 50, erledigt: 2, gesamt: 4 });
  });
  it("live nur aus Neu, Geprüft, Geplant; benachrichtigen nur einmal, nur mit Prepped-ID und Stimmen", () => {
    expect(kannLive("abgelehnt")).toBe(false);
    expect(kannLive("geplant")).toBe(true);
    expect(kannBenachrichtigen({ status: "live", externId: "w-1", stimmen: 3, liveGemeldetAm: null })).toBe(true);
    expect(kannBenachrichtigen({ status: "live", externId: "w-1", stimmen: 3, liveGemeldetAm: new Date() })).toBe(false);
    expect(kannBenachrichtigen({ status: "live", externId: null, stimmen: 3, liveGemeldetAm: null })).toBe(false);
    expect(kannBenachrichtigen({ status: "live", externId: "w-1", stimmen: 0, liveGemeldetAm: null })).toBe(false);
    expect(kannBenachrichtigen({ status: "neu", externId: "w-1", stimmen: 3, liveGemeldetAm: null })).toBe(false);
  });
  it("Zeiträume als Quartale", () => {
    expect(zeitraumVon("2026-12-20")).toBe("2026-Q4");
    expect(naechsteZeitraeume("2026-12-20", 3)).toEqual(["2026-Q4", "2027-Q1", "2027-Q2"]);
    expect(zeitraumName("2027-Q1")).toBe("1. Quartal 2027");
  });
});

describe("Umfragen: Zielgruppe ab 14 ist im Code UND im Vertrag fest", () => {
  const gut = { name: "Test", fragen: [{ typ: "skala" as const, text: "Wie gefällt es dir?" }], ausloeser: "nach_7_tagen" as const, zielgruppe: "schueler_ab14" as const, anteilMax: 0.1, laufzeitTage: 14, status: "aktiv" as const, ...UMFRAGE_REGELN };

  it("gültige Umfrage geht durch", () => { expect(umfragePruefen(gut).ok).toBe(true); });
  it("es gibt keine Zielgruppe unter 14: weder „unter 14“, noch „alle“, noch „schueler“", () => {
    expect(ZIELGRUPPEN.every((z) => z.endsWith("ab14") || z === "lehrkraefte")).toBe(true);
    for (const z of ["u14", "alle", "schueler", "unter14", "kinder"]) expect(umfragePruefen({ ...gut, zielgruppe: z }).ok).toBe(false);
  });
  it("Mindestalter ist fest 14, Zustimmung und Anonymität sind Pflicht, Aufbewahrung 12 Monate", () => {
    for (const abweichung of [{ mindestAlter: 13 }, { mindestAlter: 0 }, { nurMitZustimmung: false }, { anonym: false }, { aufbewahrungMonate: 24 }, { proPersonSperreTage: 0 }]) {
      expect(umfrageEingabeSchema.safeParse({ ...gut, ...abweichung }).success).toBe(false);
    }
    const ohneRegeln = { ...gut } as Record<string, unknown>;
    delete ohneRegeln.mindestAlter;
    expect(umfrageEingabeSchema.safeParse(ohneRegeln).success).toBe(false);
  });
  it("höchstens 3 Fragen, eine Auswahl braucht 2 bis 6 Antworten, Anteil und Laufzeit haben Grenzen", () => {
    const f = { typ: "skala" as const, text: "Frage eins?" };
    expect(umfragePruefen({ ...gut, fragen: [f, f, f] }).ok).toBe(true);
    expect(umfragePruefen({ ...gut, fragen: [f, f, f, f] }).ok).toBe(false);
    expect(umfragePruefen({ ...gut, fragen: [] }).ok).toBe(false);
    expect(umfragePruefen({ ...gut, fragen: [{ typ: "auswahl", text: "Welche?", optionen: ["nur eine"] }] }).ok).toBe(false);
    expect(umfragePruefen({ ...gut, fragen: [{ typ: "auswahl", text: "Welche?", optionen: ["a", "b"] }] }).ok).toBe(true);
    expect(umfragePruefen({ ...gut, anteilMax: 1.5 }).ok).toBe(false);
    expect(umfragePruefen({ ...gut, laufzeitTage: 200 }).ok).toBe(false);
  });
  it("Antworten von Prepped: eine Umfrage, die nicht ab 14 ist, wird verworfen", () => {
    const u = UMFRAGEN.umfragen[0]!;
    expect(umfrageSchema.safeParse(u).success).toBe(true);
    expect(umfrageSchema.safeParse({ ...u, mindestAlter: 13 }).success).toBe(false);
    expect(umfrageSchema.safeParse({ ...u, zielgruppe: "alle" }).success).toBe(false);
    expect(umfragenSchema.safeParse({ umfragen: [{ ...u, nurMitZustimmung: false }] }).success).toBe(false);
  });
  it("Status-Wechsel und Rücklauf", () => {
    expect(statusWechselErlaubt("beendet", "aktiv")).toBe(false);
    expect(statusWechselErlaubt("aktiv", "pausiert")).toBe(true);
    expect(statusWechselErlaubt("pausiert", "pausiert")).toBe(false);
    expect(statusWechselErlaubt("entwurf", "aktiv")).toBe(true);
    expect(ruecklauf({ gezeigt: 0, antworten: 0 })).toBeNull();
    expect(ruecklauf({ gezeigt: 400, antworten: 120 })).toBe(0.3);
  });
});

describe("Vertrag Version 2 (Etappe 8)", () => {
  it("nimmt die Beispielantworten des Mocks an", () => {
    expect(meldungenSchema.safeParse(MELDUNGEN).success).toBe(true);
    expect(schulAnfragenSchema.safeParse(SCHUL_ANFRAGEN).success).toBe(true);
    expect(schulZugaengeSchema.safeParse(SCHUL_ZUGAENGE).success).toBe(true);
    expect(wuenscheSchema.safeParse(WUENSCHE).success).toBe(true);
    expect(umfragenSchema.safeParse(UMFRAGEN).success).toBe(true);
  });
  it("hat fünf neue Aktionen", () => { expect([...AKTIONEN_V2]).toEqual(["meldung-entscheiden", "schul-zugang-verlaengern", "wunsch-live", "umfrage-anlegen", "umfrage-status"]); });
  it("verwirft Inhalte, Namen und Konten: Meldungen ohne Inhalt, Wünsche ohne Konto, Zugänge ohne Personen", () => {
    const m = meldungenSchema.parse({ meldungen: [{ ...MELDUNGEN.meldungen[0], inhalt: "geheimer Text", melderName: "Max Muster", kontoId: "k-1" }] });
    expect(JSON.stringify(m)).not.toMatch(/geheim|Max Muster|k-1/);
    const w = wuenscheSchema.parse({ wuensche: [{ ...WUENSCHE.wuensche[0], kontoId: "k-5", email: "x@example.at", name: "Max" }] });
    expect(JSON.stringify(w)).not.toMatch(/k-5|example\.at|Max/);
    const z = schulZugaengeSchema.parse({ schulen: [{ ...SCHUL_ZUGAENGE.schulen[0], nutzer: [{ name: "Max" }], schueler: ["Max"] }] });
    expect(JSON.stringify(z)).not.toMatch(/Max/);
  });
  it("Entscheidung: außer Freigeben ist ein Grund (mindestens 10 Zeichen) Pflicht", () => {
    expect(meldungEntscheidenEingabeSchema.safeParse({ meldungId: "m-1", entscheidung: "freigeben" }).success).toBe(true);
    for (const e of ["ausblenden", "loeschen", "verwarnen", "an_admin"]) {
      expect(meldungEntscheidenEingabeSchema.safeParse({ meldungId: "m-1", entscheidung: e }).success).toBe(false);
      expect(meldungEntscheidenEingabeSchema.safeParse({ meldungId: "m-1", entscheidung: e, grund: "zu kurz" }).success).toBe(false);
      expect(meldungEntscheidenEingabeSchema.safeParse({ meldungId: "m-1", entscheidung: e, grund: "Beleidigung, Regel 3" }).success).toBe(true);
    }
    expect(meldungEntscheidenEingabeSchema.safeParse({ meldungId: "m-1", entscheidung: "sperren_alle", grund: "irgendwas langes" }).success).toBe(false);
  });
  it("Zugang verlängern: höchstens bis 31.8.2028; Wunsch live braucht einen kurzen Text", () => {
    expect(schulZugangVerlaengernEingabeSchema.safeParse({ schuleId: "ps-1", lizenzBis: "2028-08-31" }).success).toBe(true);
    expect(schulZugangVerlaengernEingabeSchema.safeParse({ schuleId: "ps-1", lizenzBis: "2028-09-01" }).success).toBe(false);
    expect(wunschLiveEingabeSchema.safeParse({ wunschId: "w-1", text: "ab" }).success).toBe(false);
    expect(aktionAntwortV2Schema.safeParse({ ok: true, empfaenger: 3 }).success).toBe(true);
  });
});
