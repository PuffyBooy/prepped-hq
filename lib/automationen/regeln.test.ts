import { describe, expect, it } from "vitest";
import {
  briefingFaellig, briefingLeer, briefingSchluessel, briefingText, budgetSchluessel, budgetWarnung, darfAutomation, istWerktag, kontoAusZeitSchluessel,
  sentryAufgabe, sentryNeueProbleme, sentrySchluessel, STANDARD_ZEIT, wochenSchluessel, zeitEingabeSchema, zeitEinstellungAusWert, zeitEinstellungSchluessel,
  type BriefingDaten, type SentryKurz,
} from "./regeln";

// Wiener Winterzeit = UTC+1, Sommerzeit = UTC+2
const wien = (iso: string) => new Date(iso);

describe("Morgenbriefing: Zeitfenster", () => {
  it("Montag 7:29 noch nicht, 7:30 ja (Winterzeit)", () => {
    expect(briefingFaellig(wien("2026-12-21T06:29:00Z"))).toBe(false); // Mo 7:29
    expect(briefingFaellig(wien("2026-12-21T06:30:00Z"))).toBe(true); // Mo 7:30
  });
  it("in der Sommerzeit zählt die Wiener Uhr, nicht UTC", () => {
    expect(briefingFaellig(wien("2026-07-06T05:29:00Z"))).toBe(false); // Mo 7:29 Sommerzeit
    expect(briefingFaellig(wien("2026-07-06T05:30:00Z"))).toBe(true); // Mo 7:30
  });
  it("nicht am Wochenende", () => {
    expect(istWerktag("2026-12-25")).toBe(true); // Freitag
    expect(istWerktag("2026-12-26")).toBe(false); // Samstag
    expect(briefingFaellig(wien("2026-12-26T08:00:00Z"))).toBe(false);
    expect(briefingFaellig(wien("2026-12-27T08:00:00Z"))).toBe(false);
  });
  it("bis 12:00, danach nicht mehr", () => {
    expect(briefingFaellig(wien("2026-12-22T10:59:00Z"))).toBe(true); // Di 11:59
    expect(briefingFaellig(wien("2026-12-22T11:00:00Z"))).toBe(false); // Di 12:00
  });
  it("rund um Mitternacht UTC gilt der Wiener Tag", () => {
    // Sonntag 22:45 UTC = Montag 23:45? Nein: So 23:30 Wien ist noch Sonntag, aber Mo 0:30 Wien ist Montag, zu früh
    expect(briefingFaellig(wien("2026-12-20T23:45:00Z"))).toBe(false);
  });
});

describe("Schlüssel", () => {
  it("Briefing: je Person und Wiener Tag verschieden", () => {
    expect(briefingSchluessel("k1", "2026-12-21")).toBe("auto_lauf:morgen:k1:2026-12-21");
    expect(briefingSchluessel("k1", "2026-12-22")).not.toBe(briefingSchluessel("k1", "2026-12-21"));
    expect(briefingSchluessel("k2", "2026-12-21")).not.toBe(briefingSchluessel("k1", "2026-12-21"));
  });
  it("Woche = Montag der Wiener Woche, auch am Sonntagabend und Montag früh", () => {
    expect(wochenSchluessel(wien("2026-12-21T07:00:00Z"))).toBe("2026-12-21");
    expect(wochenSchluessel(wien("2026-12-27T22:30:00Z"))).toBe("2026-12-21"); // So 23:30 Wien
    expect(wochenSchluessel(wien("2026-12-27T23:30:00Z"))).toBe("2026-12-28"); // Mo 0:30 Wien
  });
  it("Budget: je Person, Woche und Stufe", () => {
    expect(budgetSchluessel("k1", "2026-12-21", "warnung")).not.toBe(budgetSchluessel("k1", "2026-12-21", "ueberschritten"));
    expect(budgetSchluessel("k1", "2026-12-21", "warnung")).not.toBe(budgetSchluessel("k1", "2026-12-28", "warnung"));
  });
  it("Sentry und Einstellung", () => {
    expect(sentrySchluessel("42")).toBe("auto_sentry:42");
    expect(kontoAusZeitSchluessel(zeitEinstellungSchluessel("abc"))).toBe("abc");
    expect(kontoAusZeitSchluessel("ki_auto:abc")).toBeNull();
  });
});

describe("Einstellung", () => {
  it("Standard ist alles aus, Kaputtes auch", () => {
    expect(zeitEinstellungAusWert(undefined)).toEqual(STANDARD_ZEIT);
    expect(zeitEinstellungAusWert([true])).toEqual(STANDARD_ZEIT);
    expect(zeitEinstellungAusWert({ morgenbriefing: "ja", sentry_aufgabe: 1 })).toEqual(STANDARD_ZEIT);
  });
  it("liest nur bekannte Schalter", () => {
    expect(zeitEinstellungAusWert({ morgenbriefing: true, fremd: true })).toEqual({ ...STANDARD_ZEIT, morgenbriefing: true });
  });
  it("Eingabe wird geprüft", () => {
    expect(zeitEingabeSchema.safeParse({ automation: "morgenbriefing", an: true }).success).toBe(true);
    expect(zeitEingabeSchema.safeParse({ automation: "mail_senden", an: true }).success).toBe(false);
    expect(zeitEingabeSchema.safeParse({ automation: "morgenbriefing", an: "ja" }).success).toBe(false);
  });
  it("Sentry und Budget nur für Owner und Admin, Briefing für alle", () => {
    expect(darfAutomation("support", "morgenbriefing")).toBe(true);
    expect(darfAutomation("extern", "morgenbriefing")).toBe(true);
    for (const a of ["sentry_aufgabe", "budget_warnung"] as const) {
      expect(darfAutomation("owner", a)).toBe(true);
      expect(darfAutomation("admin", a)).toBe(true);
      expect(darfAutomation("support", a)).toBe(false);
      expect(darfAutomation(null, a)).toBe(false);
    }
  });
});

const leer: BriefingDaten = { aufgaben: { gesamt: 0, ueberfaellig: 0, titel: [] }, termine: { gesamt: 0, eintraege: [] }, fristen: { gesamt: 0, ueberfaellig: 0 }, entwuerfe: 0, mails: 0 };

describe("Briefing-Text", () => {
  it("leerer Tag", () => expect(briefingLeer(leer)).toBe(true));
  it("alles zusammen, mit Zahlen und Titeln", () => {
    const t = briefingText({
      aufgaben: { gesamt: 3, ueberfaellig: 1, titel: ["Landingpage prüfen", "Rechnung ablegen", "Post planen"] },
      termine: { gesamt: 2, eintraege: ["09:00 Standup", "14:00 Schulgespräch"] },
      fristen: { gesamt: 1, ueberfaellig: 0 }, entwuerfe: 2, mails: 4,
    });
    expect(t).toBe("Dein Tag: 3 Aufgaben fällig, 1 überfällig (Landingpage prüfen; Rechnung ablegen; Post planen). 2 Termine heute (09:00 Standup; 14:00 Schulgespräch). 1 Frist in den nächsten 7 Tagen. 2 KI-Entwürfe warten auf Bestätigung. 4 offene Mail-Gespräche.");
  });
  it("Einzahl und nur, was da ist", () => {
    const t = briefingText({ ...leer, entwuerfe: 1, mails: 1 });
    expect(t).toBe("Dein Tag: 1 KI-Entwurf wartet auf Bestätigung. 1 offenes Mail-Gespräch.");
    expect(t).not.toContain("Aufgabe");
  });
  it("alle überfällig", () => {
    expect(briefingText({ ...leer, aufgaben: { gesamt: 2, ueberfaellig: 2, titel: [] } })).toBe("Dein Tag: 2 Aufgaben fällig, alle überfällig.");
  });
  it("bleibt unter 300 Zeichen: zuerst fallen Titel weg, nie die Zahlen", () => {
    const lang = "x".repeat(200);
    const t = briefingText({
      aufgaben: { gesamt: 12, ueberfaellig: 4, titel: [lang, lang, lang] },
      termine: { gesamt: 5, eintraege: [lang, lang] },
      fristen: { gesamt: 3, ueberfaellig: 1 }, entwuerfe: 7, mails: 9,
    });
    expect(t.length).toBeLessThanOrEqual(300);
    expect(t).toContain("12 Aufgaben fällig, 4 überfällig");
    expect(t).toContain("9 offene Mail-Gespräche");
  });
});

const p = (id: string, anzahl: number): SentryKurz => ({ id, titel: `Fehler ${id}`, ort: "app/seite.tsx", anzahl, zuletzt: "2026-12-21T05:00:00Z", projekt: "prepped", link: `https://sentry.io/x/${id}` });

describe("Sentry → Aufgabe", () => {
  it("nimmt nur Probleme ab der Schwelle (Standard 20), häufigste zuerst", () => {
    const r = sentryNeueProbleme([p("a", 19), p("b", 20), p("c", 50)], new Set());
    expect(r.map((x) => x.id)).toEqual(["c", "b"]);
  });
  it("bekannte Probleme nie wieder", () => {
    expect(sentryNeueProbleme([p("a", 99), p("b", 30)], new Set(["a"])).map((x) => x.id)).toEqual(["b"]);
  });
  it("eigene Schwelle", () => expect(sentryNeueProbleme([p("a", 5)], new Set(), 5)).toHaveLength(1));
  it("Titel beginnt mit „Fehler: “, ist begrenzt und enthält den Link", () => {
    const a = sentryAufgabe(p("a", 25));
    expect(a.titel).toBe("Fehler: Fehler a");
    expect(a.beschreibung).toContain("25-mal");
    expect(a.beschreibung).toContain("https://sentry.io/x/a");
    expect(a.prio).toBe("mittel");
    const lang = sentryAufgabe({ ...p("b", 500), titel: "y".repeat(400) });
    expect(lang.titel.length).toBeLessThanOrEqual(160);
    expect(lang.prio).toBe("hoch");
  });
  it("ohne Ort und Link keine leeren Zeilen", () => {
    const a = sentryAufgabe({ ...p("a", 25), ort: "", link: null, zuletzt: null, projekt: "" });
    expect(a.beschreibung.split("\n")).toHaveLength(2); // Hinweis „Text aus Sentry“ + Anzahl
  });
});

describe("Budget-Warnung", () => {
  it("unter der Schwelle keine Warnung", () => expect(budgetWarnung(40, 100, 80)).toBeNull());
  it("ab der Schwelle Warnung", () => {
    const w = budgetWarnung(80, 100, 80);
    expect(w?.stufe).toBe("warnung");
    expect(w?.text).toContain("80 %");
  });
  it("ab dem Budget überschritten", () => {
    const w = budgetWarnung(100, 100, 80);
    expect(w?.stufe).toBe("ueberschritten");
    expect(w?.text).toContain("überschritten");
  });
  it("Budget 0 heißt kein Budget: keine Warnung", () => expect(budgetWarnung(50, 0, 80)).toBeNull());
});
