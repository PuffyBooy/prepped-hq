import { describe, expect, it } from "vitest";
import { nachbarStatus, ordnen, passtInBereich, passtZurSuche, verschieben } from "@/lib/aufgaben-board";

const HEUTE = "2026-12-16";
const a = (x: Partial<Parameters<typeof passtInBereich>[0]> = {}) => ({ status: "geplant", frist: null, zustaendigId: null, projektId: null, neu: false, titel: "Test", nummer: 100, ...x });

describe("Aufgaben-Board: Bereiche", () => {
  it("Meine: nur mir zugewiesene", () => {
    expect(passtInBereich(a({ zustaendigId: "ich" }), { art: "meine" }, "ich", HEUTE)).toBe(true);
    expect(passtInBereich(a({ zustaendigId: "du" }), { art: "meine" }, "ich", HEUTE)).toBe(false);
  });
  it("Heute und Überfällig zählen nur offene Aufgaben", () => {
    expect(passtInBereich(a({ frist: HEUTE }), { art: "heute" }, "ich", HEUTE)).toBe(true);
    expect(passtInBereich(a({ frist: HEUTE, status: "erledigt" }), { art: "heute" }, "ich", HEUTE)).toBe(false);
    expect(passtInBereich(a({ frist: "2026-12-15" }), { art: "ueber" }, "ich", HEUTE)).toBe(true);
    expect(passtInBereich(a({ frist: HEUTE }), { art: "ueber" }, "ich", HEUTE)).toBe(false);
    expect(passtInBereich(a({ frist: "2026-12-15", status: "erledigt" }), { art: "ueber" }, "ich", HEUTE)).toBe(false);
  });
  it("Projekt und Neu für dich", () => {
    expect(passtInBereich(a({ projektId: "p" }), { art: "projekt", id: "p" }, "ich", HEUTE)).toBe(true);
    expect(passtInBereich(a({ projektId: "q" }), { art: "projekt", id: "p" }, "ich", HEUTE)).toBe(false);
    expect(passtInBereich(a({ neu: true }), { art: "neu" }, "ich", HEUTE)).toBe(true);
    expect(passtInBereich(a(), { art: "alle" }, "ich", HEUTE)).toBe(true);
  });
  it("Suche findet Titel und PRE-Nummer", () => {
    expect(passtZurSuche({ titel: "Bug: Upload bricht ab", nummer: 138 }, "upload")).toBe(true);
    expect(passtZurSuche({ titel: "Bug: Upload bricht ab", nummer: 138 }, "PRE-138")).toBe(true);
    expect(passtZurSuche({ titel: "Bug: Upload bricht ab", nummer: 138 }, "138")).toBe(true);
    expect(passtZurSuche({ titel: "Bug: Upload bricht ab", nummer: 138 }, "kalender")).toBe(false);
    expect(passtZurSuche({ titel: "x", nummer: 1 }, "  ")).toBe(true);
  });
});

describe("Aufgaben-Board: Tastatur und Sortierung", () => {
  it("Pfeil links/rechts wandert durch die Spalten und bleibt am Rand stehen", () => {
    expect(nachbarStatus("geplant", 1)).toBe("in_arbeit");
    expect(nachbarStatus("geplant", -1)).toBe("eingang");
    expect(nachbarStatus("eingang", -1)).toBe("eingang");
    expect(nachbarStatus("erledigt", 1)).toBe("erledigt");
  });
  it("nur eine echte Bewegung ist eine Änderung", () => {
    expect(verschieben("eingang", "geplant")).toEqual({ nach: "geplant", geaendert: true });
    expect(verschieben("eingang", "eingang")).toEqual({ nach: "eingang", geaendert: false });
  });
  it("Hoch zuerst, dann früheste Frist, ohne Frist zuletzt, dann neueste Nummer", () => {
    const liste = [
      { prio: "mittel", frist: null, nummer: 105 },
      { prio: "hoch", frist: "2026-12-20", nummer: 101 },
      { prio: "mittel", frist: "2026-12-17", nummer: 102 },
      { prio: "hoch", frist: "2026-12-18", nummer: 103 },
      { prio: "mittel", frist: null, nummer: 110 },
    ];
    expect(ordnen(liste).map((x) => x.nummer)).toEqual([103, 101, 102, 110, 105]);
    // die Eingabe bleibt unverändert
    expect(liste[0]?.nummer).toBe(105);
  });
});
