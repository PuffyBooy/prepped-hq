import { describe, expect, it } from "vitest";
import { begruessung, heuteSatz, onlineText, vorZeit, vorname, wienerStunde } from "@/lib/heute-regeln";

describe("Heute: Begrüßung in Wiener Zeit", () => {
  it("rechnet die Zeitzone richtig (Winter: UTC+1)", () => {
    expect(wienerStunde(new Date("2026-12-17T08:30:00Z"))).toBe(9);
    expect(wienerStunde(new Date("2026-12-17T23:30:00Z"))).toBe(0);
  });

  it("kennt Morgen, Tag, Abend und Nacht", () => {
    expect(begruessung(new Date("2026-12-17T08:00:00Z"))).toBe("Guten Morgen");
    expect(begruessung(new Date("2026-12-17T12:00:00Z"))).toBe("Guten Tag");
    expect(begruessung(new Date("2026-12-17T17:30:00Z"))).toBe("Guten Abend");
    expect(begruessung(new Date("2026-12-17T01:00:00Z"))).toBe("Gute Nacht");
  });

  it("im Sommer gilt UTC+2", () => {
    expect(wienerStunde(new Date("2027-07-01T08:30:00Z"))).toBe(10);
  });
});

describe("Heute: Texte", () => {
  it("formuliert den Satz je nach Zahl", () => {
    expect(heuteSatz(0)).toBe("Nichts wartet auf dich.");
    expect(heuteSatz(1)).toBe("1 Ding braucht dich.");
    expect(heuteSatz(3)).toBe("3 Dinge brauchen dich.");
  });

  it("nimmt den Vornamen", () => {
    expect(vorname("Alex Hoebe")).toBe("Alex");
    expect(vorname("  Mia  ")).toBe("Mia");
  });

  it("schreibt „3 von 4 online“", () => {
    expect(onlineText(3, 4)).toBe("3 von 4 online");
  });

  it("sagt, wie lange etwas her ist", () => {
    const jetzt = new Date("2026-12-17T12:00:00Z");
    expect(vorZeit(new Date("2026-12-17T11:59:40Z"), jetzt)).toBe("gerade eben");
    expect(vorZeit(new Date("2026-12-17T11:55:00Z"), jetzt)).toBe("vor 5 Min");
    expect(vorZeit(new Date("2026-12-17T09:00:00Z"), jetzt)).toBe("vor 3 Std");
    expect(vorZeit(new Date("2026-12-16T09:00:00Z"), jetzt)).toBe("gestern");
    expect(vorZeit(new Date("2026-12-10T09:00:00Z"), jetzt)).toBe("vor 7 Tagen");
  });
});
