import { describe, expect, it } from "vitest";
import {
  berichtAbschnitte, berichtChatText, berichtFenster, berichtKurzfassung, berichtMarkdown, berichtSatz, berichtTitel, BERICHT_FUSS, fensterZeiten, isoWoche, letzterTermin, zeitraumText,
  type BerichtDaten,
} from "@/lib/bericht-regeln";
import { wienerZeit } from "@/lib/kalender-regeln";

const daten = (extra: Partial<BerichtDaten> = {}): BerichtDaten => ({
  version: 1, von: "2026-12-14", bis: "2026-12-20",
  zahlen: { stand: "2026-12-21T06:00:00Z", beispiel: false, veraltet: false, neueKonten: 12, kontenGesamt: 2903, aktivWoche: 340, northStar: 120, northStarVorwoche: 100, lernseiten: 420, kiKosten: 38.2, kiJeAktiv: 0.11, fehlerrate: 0.012, offeneSchulAnfragen: 3 },
  zahlenHinweis: null,
  aufgaben: { erledigt: 2, neu: 4, offen: 23, ueberfaellig: 2, imReview: 1, erledigtListe: [{ nummer: 112, titel: "Login am Handy beheben" }, { nummer: 117, titel: "Antwort an aws" }] },
  social: { veroeffentlicht: [{ titel: "Karussell „5 Lernmythen“", kanaele: ["Instagram"] }], kennzahlen: { reichweite: 1200, saves: 30, shares: 9, klicks: 22, registrierungen: 2 }, geplantNaechste7: 1, wartetAufFreigabe: 1, entwuerfe: 2 },
  postfach: { offen: 5, wartet: 1, ohneZustaendige: 1, neu: 9, erledigt: 7 },
  fristen: { ueberfaellig: 0, naechste: [{ titel: "Antwort auf Rückfragen", datum: "2026-12-23", zustaendig: "Alex Hoebe" }] },
  releases: { gesamt: 1, fuerNutzer: 1, liste: [{ text: "Startseite am iPad repariert", bereich: "Schüler" }] },
  ...extra,
});

describe("Wochenbericht: Zeitplan", () => {
  it("rechnet die ISO-Woche samt Jahr (Jahreswechsel)", () => {
    expect(isoWoche("2026-12-14")).toEqual({ kw: 51, jahr: 2026 });
    expect(isoWoche("2026-12-28")).toEqual({ kw: 53, jahr: 2026 });
    expect(isoWoche("2027-01-01")).toEqual({ kw: 53, jahr: 2026 });
    expect(isoWoche("2027-01-04")).toEqual({ kw: 1, jahr: 2027 });
  });

  it("findet den letzten Termin Montag 7:30 (Wiener Zeit)", () => {
    // Montag, 21.12.2026
    const vor = letzterTermin(wienerZeit("2026-12-21", "07:29"), "2026-12-21", "mo-0730");
    expect(vor.tag).toBe("2026-12-14");
    const ab = letzterTermin(wienerZeit("2026-12-21", "07:30"), "2026-12-21", "mo-0730");
    expect(ab.tag).toBe("2026-12-21");
    expect(letzterTermin(wienerZeit("2026-12-23", "12:00"), "2026-12-23", "mo-0730").tag).toBe("2026-12-21");
    expect(letzterTermin(wienerZeit("2026-12-23", "12:00"), "2026-12-23", "mo-0900").tag).toBe("2026-12-21");
    expect(letzterTermin(wienerZeit("2026-12-23", "12:00"), "2026-12-23", "fr-1600").tag).toBe("2026-12-18");
  });

  it("Montag deckt die Woche davor ab, Freitag die laufende", () => {
    expect(berichtFenster("2026-12-21", "mo-0730")).toEqual({ von: "2026-12-14", bis: "2026-12-20", kw: 51, jahr: 2026 });
    expect(berichtFenster("2026-12-18", "fr-1600")).toEqual({ von: "2026-12-14", bis: "2026-12-18", kw: 51, jahr: 2026 });
    const z = fensterZeiten({ von: "2026-12-14", bis: "2026-12-20" });
    expect(z.von.getTime()).toBe(wienerZeit("2026-12-14", "00:00").getTime());
    expect(z.bis.getTime()).toBe(wienerZeit("2026-12-21", "00:00").getTime());
  });

  it("schreibt den Zeitraum als Text", () => {
    expect(zeitraumText("2026-12-14", "2026-12-20")).toBe("14.–20. Dezember 2026");
    expect(zeitraumText("2026-12-28", "2027-01-03")).toBe("28. Dezember 2026 – 3. Jänner 2027");
    expect(berichtTitel(berichtFenster("2026-12-21", "mo-0730"))).toBe("KW 51 · 14.–20. Dezember 2026");
  });
});

describe("Wochenbericht: feste Vorlage (keine KI)", () => {
  it("hat die sechs Abschnitte in fester Reihenfolge", () => {
    expect(berichtAbschnitte(daten()).map((a) => a.id)).toEqual(["zahlen", "aufgaben", "social", "postfach", "fristen", "releases"]);
  });

  it("gleiche Daten ergeben immer denselben Text", () => {
    expect(berichtMarkdown("KW 51", daten(), [], "")).toBe(berichtMarkdown("KW 51", daten(), [], ""));
  });

  it("zeigt Zahlen und Listen, die Fußzeile und keine Platzhalter", () => {
    const md = berichtMarkdown("KW 51 · 14.–20. Dezember 2026", daten(), [], "Danke an alle.");
    expect(md).toContain("# Wochenbericht KW 51");
    expect(md).toContain("## Kommentar");
    expect(md).toContain("Danke an alle.");
    expect(md).toContain("Neue Konten (7 Tage): 12");
    expect(md).toContain("PRE-112 Login am Handy beheben");
    expect(md).toContain("23.12. Antwort auf Rückfragen (Alex Hoebe)");
    expect(md).toContain(BERICHT_FUSS);
    expect(md).not.toMatch(/undefined|NaN|\[object/);
  });

  it("lässt ausgeblendete Abschnitte weg", () => {
    const md = berichtMarkdown("KW 51", daten(), ["social", "fristen"], "");
    expect(md).not.toContain("## Social Media");
    expect(md).not.toContain("## Fristen");
    expect(md).toContain("## Aufgaben");
  });

  it("sagt ruhig, wenn Prepped nicht verbunden ist", () => {
    const d = daten({ zahlen: null, zahlenHinweis: "Prepped ist nicht verbunden, darum gibt es hier keine Zahlen." });
    expect(berichtKurzfassung(d)[0]).toMatch(/nicht verbunden/);
    expect(berichtMarkdown("KW 51", d, [], "")).toContain("Prepped ist nicht verbunden");
  });

  it("kennzeichnet Beispieldaten und veraltete Zahlen", () => {
    const z = daten().zahlen!;
    expect(JSON.stringify(berichtAbschnitte(daten({ zahlen: { ...z, beispiel: true } })))).toContain("Beispieldaten");
    expect(JSON.stringify(berichtAbschnitte(daten({ zahlen: { ...z, veraltet: true } })))).toContain("letzte gespeicherte Stand");
  });

  it("die Kurzfassung nennt die Mehrzahl richtig", () => {
    const k = berichtKurzfassung(daten({ aufgaben: { ...daten().aufgaben, erledigt: 1, ueberfaellig: 0 } }));
    expect(k.join(" ")).toContain("1 Aufgabe erledigt");
    expect(k.join(" ")).not.toContain("überfällig");
  });

  it("die Nachricht für #general ist kurz und trägt den Link", () => {
    const t = berichtChatText("KW 51 · 14.–20. Dezember 2026", daten(), "https://team.example/bericht?id=1", "");
    expect(t).toContain("Wochenbericht KW 51");
    expect(t).toContain("Ganzer Bericht: https://team.example/bericht?id=1");
    expect(t.length).toBeLessThan(900);
  });

  it("der Satz unter der Überschrift folgt dem Status", () => {
    expect(berichtSatz(null, null)).toMatch(/Noch kein Bericht/);
    expect(berichtSatz("entwurf", "KW 51 · 14.–20. Dezember 2026")).toBe("KW 51 liegt als Entwurf bereit. Prüfe ihn, dann sendest du ihn ans Team.");
    expect(berichtSatz("gesendet", "KW 51 · x")).toBe("KW 51 ist gesendet.");
  });
});
