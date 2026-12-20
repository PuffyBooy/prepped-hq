import { describe, expect, it } from "vitest";
import { bereichRaten, githubTextKuerzen, neuBeiPreppedText, oeffentlichStandard, releaseChatText, releaseFiltern, releaseSatz, releaseSocialTitel } from "@/lib/releases-regeln";

describe("Releases: Regeln", () => {
  it("rät den Bereich aus dem Titel, ein Label gewinnt", () => {
    expect(bereichRaten("Startseite am iPad hochkant: Bild steht wieder neben dem Text")).toBe("schueler");
    expect(bereichRaten("Updates räumen alten Speicher-Ballast automatisch auf")).toBe("technik");
    expect(bereichRaten("Lehrkräfte sehen den Lernstand ihrer Klasse")).toBe("lehrkraefte");
    expect(bereichRaten("Admin: Meldungen entscheiden")).toBe("admin");
    expect(bereichRaten("Neues Video", ["bereich:technik"])).toBe("technik");
    expect(bereichRaten("Docker Update", ["bereich: lehrkraft"])).toBe("lehrkraefte");
  });

  it("Schüler und Lehrkräfte sind standardmäßig sichtbar, Admin und Technik nicht", () => {
    expect(oeffentlichStandard("schueler")).toBe(true);
    expect(oeffentlichStandard("lehrkraefte")).toBe(true);
    expect(oeffentlichStandard("admin")).toBe(false);
    expect(oeffentlichStandard("technik")).toBe(false);
  });

  it("kürzt den PR-Text und entfernt Verweise auf Werkzeuge und Sitzungen", () => {
    const t = githubTextKuerzen("## Was\n\nDas Bild sitzt wieder **neben** dem Text.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nhttps://claude.ai/code/session_abc\n<!-- intern -->");
    expect(t).toBe("Was Das Bild sitzt wieder neben dem Text.");
    expect(githubTextKuerzen(null)).toBe("");
    expect(githubTextKuerzen("a ".repeat(500)).length).toBeLessThanOrEqual(600);
  });

  it("baut Chat-Text und Social-Titel aus dem Changelog-Text", () => {
    expect(releaseChatText("  Neues Video auf der Startseite  ", 173)).toBe("Neu bei Prepped: Neues Video auf der Startseite (#173)");
    expect(releaseChatText("Version v1.2", null)).toBe("Neu bei Prepped: Version v1.2");
    expect(releaseSocialTitel("x".repeat(400)).length).toBeLessThanOrEqual(160);
  });

  it("filtert nach Bereich, Sichtbarkeit und Suche", () => {
    const l = [
      { titel: "A", text: "Video", bereich: "schueler", oeffentlich: true },
      { titel: "B", text: "Docker", bereich: "technik", oeffentlich: false },
    ];
    expect(releaseFiltern(l, { bereich: "technik" }).map((x) => x.titel)).toEqual(["B"]);
    expect(releaseFiltern(l, { nurSichtbar: true }).map((x) => x.titel)).toEqual(["A"]);
    expect(releaseFiltern(l, { suche: "docker" }).map((x) => x.titel)).toEqual(["B"]);
    expect(releaseFiltern(l, {})).toHaveLength(2);
  });

  it("der Satz zählt die letzten 7 Tage", () => {
    const jetzt = new Date("2026-12-20T12:00:00Z");
    expect(releaseSatz([], jetzt)).toBe("Noch keine Änderungen aus GitHub.");
    expect(releaseSatz([{ gemergtAm: "2026-11-01T10:00:00Z", oeffentlich: true }], jetzt)).toBe("Seit 7 Tagen ist nichts Neues live gegangen.");
    expect(releaseSatz([{ gemergtAm: "2026-12-19T10:00:00Z", oeffentlich: true }, { gemergtAm: "2026-12-18T10:00:00Z", oeffentlich: false }], jetzt)).toBe("2 Änderungen in den letzten 7 Tagen, 1 davon für Nutzer:innen sichtbar.");
  });

  it("„Neu bei Prepped“ gruppiert nach Datum, neueste zuerst", () => {
    const t = neuBeiPreppedText([{ gemergtAm: "2026-12-15T10:00:00Z", text: "Zweites" }, { gemergtAm: "2026-12-16T10:00:00Z", text: "Erstes" }, { gemergtAm: "2026-12-16T08:00:00Z", text: "Drittes" }]);
    expect(t).toBe("Neu bei Prepped\n\n16.12.2026\n- Erstes\n- Drittes\n\n15.12.2026\n- Zweites");
  });
});
