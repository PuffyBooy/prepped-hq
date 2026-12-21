import { describe, expect, it } from "vitest";
import { freigabePruefsumme } from "@/lib/social-pruefsumme";
import {
  freigabeLuecken, hashtagsBereinigen, kalenderwoche, kennzahlenLesen, kennzahlenSumme, montagVon, socialSatz, uebergangErlaubt, utmLink, vorlagenLinkOk, wochenTage,
} from "@/lib/social-regeln";
import { inlineTeile, kurzname, markdownBloecke, seiteAenderbar, seiteSichtbar, verknuepfungen } from "@/lib/wissen-regeln";

const JETZT = new Date("2026-12-20T10:00:00Z");
const MORGEN = new Date("2026-12-21T17:00:00Z");

describe("Social: reine Regeln", () => {
  it("Freigabe-Fingerabdruck ändert sich bei jeder inhaltlichen Änderung, nicht bei der Kanal-Reihenfolge", () => {
    const basis = { titel: "Reel", text: "Text", hashtags: "#prepped", geplantFuer: MORGEN, kanaele: ["tiktok", "instagram"] };
    const a = freigabePruefsumme(basis);
    expect(freigabePruefsumme({ ...basis, kanaele: ["instagram", "tiktok"] })).toBe(a);
    expect(freigabePruefsumme({ ...basis, text: "Text!" })).not.toBe(a);
    expect(freigabePruefsumme({ ...basis, titel: "Reel 2" })).not.toBe(a);
    expect(freigabePruefsumme({ ...basis, hashtags: "#matura" })).not.toBe(a);
    expect(freigabePruefsumme({ ...basis, geplantFuer: new Date(MORGEN.getTime() + 60_000) })).not.toBe(a);
    expect(freigabePruefsumme({ ...basis, kanaele: ["instagram"] })).not.toBe(a);
  });

  it("Vor der Freigabe müssen Kanal, Zeit und Text stimmen", () => {
    expect(freigabeLuecken({ titel: "x", text: "Hallo", geplantFuer: MORGEN, kanaele: ["instagram"] }, JETZT)).toEqual([]);
    expect(freigabeLuecken({ titel: "x", text: "Hallo", geplantFuer: MORGEN, kanaele: [] }, JETZT)).toHaveLength(1);
    expect(freigabeLuecken({ titel: "x", text: "Hallo", geplantFuer: null, kanaele: ["instagram"] }, JETZT)[0]).toMatch(/Datum/);
    expect(freigabeLuecken({ titel: "x", text: "Hallo", geplantFuer: new Date("2026-12-19T10:00:00Z"), kanaele: ["instagram"] }, JETZT)[0]).toMatch(/Vergangenheit/);
    expect(freigabeLuecken({ titel: "x", text: "  ", geplantFuer: MORGEN, kanaele: ["instagram"] }, JETZT)[0]).toMatch(/Text/);
    expect(freigabeLuecken({ titel: "x", text: "a".repeat(2201), geplantFuer: MORGEN, kanaele: ["instagram"] }, JETZT)[0]).toMatch(/zu lang/);
  });

  it("Status: von „Entwurf“ geht es nicht direkt zu „Freigegeben“ oder „Geplant“", () => {
    expect(uebergangErlaubt("entwurf", "zur_freigabe")).toBe(true);
    expect(uebergangErlaubt("entwurf", "freigegeben")).toBe(false);
    expect(uebergangErlaubt("entwurf", "geplant")).toBe(false);
    expect(uebergangErlaubt("zur_freigabe", "geplant")).toBe(false);
    expect(uebergangErlaubt("veroeffentlicht", "entwurf")).toBe(false);
  });

  it("Kennzahlen: nur fünf Summen, fremde Felder (etwa Personen) fallen weg", () => {
    expect(kennzahlenLesen(JSON.stringify({ reichweite: 100, saves: 5, shares: 2, klicks: 9, registrierungen: 1, nutzer: ["a@b.at"] }))).toEqual({ reichweite: 100, saves: 5, shares: 2, klicks: 9, registrierungen: 1 });
    expect(kennzahlenLesen("kaputt")).toBeNull();
    expect(kennzahlenLesen(JSON.stringify({ reichweite: -5, saves: "x" }))).toEqual({ reichweite: 0, saves: 0, shares: 0, klicks: 0, registrierungen: 0 });
    expect(kennzahlenSumme([{ reichweite: 1, saves: 2, shares: 3, klicks: 4, registrierungen: 5 }, null, { reichweite: 10, saves: 0, shares: 0, klicks: 0, registrierungen: 1 }])).toEqual({ reichweite: 11, saves: 2, shares: 3, klicks: 4, registrierungen: 6 });
  });

  it("UTM-Link, Hashtags, Woche, KW und Satz", () => {
    expect(utmLink("instagram", 212)).toBe("https://prepped.at/?utm_source=instagram&utm_medium=social&utm_campaign=sm-212");
    expect(hashtagsBereinigen("lernen, #matura  ##lernen #a-b!")).toBe("#lernen #matura #ab");
    expect(montagVon("2026-12-20")).toBe("2026-12-14");
    expect(wochenTage("2026-12-14")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(kalenderwoche("2026-12-16")).toBe(51);
    expect(socialSatz(2, { tag: "2026-12-20", uhr: "18:00" }, "2026-12-20")).toBe("2 Posts warten auf Freigabe, nächster Post heute 18:00.");
    expect(socialSatz(0, null, "2026-12-20")).toBe("Kein Post wartet auf Freigabe, nichts geplant.");
  });

  it("Vorlagen-Links nur mit https", () => {
    expect(vorlagenLinkOk("https://www.canva.com/design/x")).toBe(true);
    expect(vorlagenLinkOk("http://canva.com/x")).toBe(false);
    expect(vorlagenLinkOk("javascript:alert(1)")).toBe(false);
    expect(vorlagenLinkOk("canva.com")).toBe(false);
  });
});

describe("Wissen: reine Regeln", () => {
  it("Sichtbarkeit und Ändern je Rolle", () => {
    const owner = { owner: true, admin: false, extern: false };
    const admin = { owner: false, admin: true, extern: false };
    const mia = { owner: false, admin: false, extern: false };
    const sarah = { owner: false, admin: false, extern: true };
    expect(seiteSichtbar("owner_admin", owner)).toBe(true);
    expect(seiteSichtbar("owner_admin", admin)).toBe(true);
    expect(seiteSichtbar("owner_admin", mia)).toBe(false);
    expect(seiteSichtbar("owner_admin", sarah)).toBe(false);
    expect(seiteSichtbar("alle", mia)).toBe(true);
    expect(seiteSichtbar("alle", sarah)).toBe(false);
    expect(seiteSichtbar("extern", sarah)).toBe(true);
    expect(seiteAenderbar("alle", mia)).toBe(true);
    expect(seiteAenderbar("owner_admin", mia)).toBe(false);
    expect(seiteAenderbar("extern", sarah)).toBe(false);
  });

  it("Kurzname, Verknüpfungen und Markdown-Blöcke (nie HTML)", () => {
    expect(kurzname("Konzept: Zusammen lernen")).toBe("konzept-zusammen-lernen");
    expect(kurzname("Förderungen & Fristen")).toBe("foerderungen-fristen");
    expect(kurzname("???")).toBe("seite");
    expect(verknuepfungen("Siehe [[Betrieb & Server]] und [[betrieb & server]], dazu [[Roadmap]].")).toEqual(["Betrieb & Server", "Roadmap"]);
    expect(inlineTeile("Ein **Hinweis** und [[Seite]]")).toEqual([{ art: "text", text: "Ein " }, { art: "fett", text: "Hinweis" }, { art: "text", text: " und " }, { art: "link", titel: "Seite" }]);
    const b = markdownBloecke("## Titel\n- eins\n- zwei\n- [x] fertig\n- [ ] offen\n> Hinweis\n| A | B |\n| --- | --- |\n| 1 | 2 |\n<script>alert(1)</script>");
    expect(b.map((x) => x.art)).toEqual(["h2", "liste", "checkliste", "hinweis", "tabelle", "absatz"]);
    expect(b[4]).toEqual({ art: "tabelle", kopf: ["A", "B"], zeilen: [["1", "2"]] });
    // Rohes HTML bleibt ein Textstück (die Seite zeigt Text, nie HTML)
    expect(b[5]).toEqual({ art: "absatz", teile: [{ art: "text", text: "<script>alert(1)</script>" }] });
  });
});
