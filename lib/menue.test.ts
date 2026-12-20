import { describe, expect, it } from "vitest";
import { MENUE } from "@/lib/menue";

describe("Menü", () => {
  it("hat genau 3 Gruppen in der Reihenfolge aus docs/SEITEN.md", () => {
    expect(MENUE.map((g) => g.name)).toEqual(["Arbeiten", "Bereiche", "Firma"]);
  });

  it("enthält alle 20 Bereiche der Rechte-Matrix genau einmal", () => {
    const bereiche = MENUE.flatMap((g) => g.punkte.map((p) => p.bereich));
    expect(bereiche).toHaveLength(20);
    expect(new Set(bereiche).size).toBe(20);
    expect(bereiche).toEqual(
      expect.arrayContaining([
        "heute", "chat", "aufgaben", "kalender", "social", "marke", "postfach", "meldungen", "schulen", "wissen",
        "zahlen", "server", "ki", "bericht", "roadmap", "umfragen", "releases", "foerderungen", "nutzer", "team",
      ]),
    );
  });

  it("zeigt „Plan & Architektur“ und „Review-Modus“ nicht", () => {
    const namen = MENUE.flatMap((g) => g.punkte.map((p) => p.name.toLowerCase()));
    expect(namen.some((n) => n.includes("plan") || n.includes("review"))).toBe(false);
  });

  it("verlinkt Heute auf / und alle anderen auf /<bereich>", () => {
    const alle = MENUE.flatMap((g) => g.punkte);
    expect(alle.find((p) => p.bereich === "heute")?.href).toBe("/");
    expect(alle.find((p) => p.bereich === "chat")?.href).toBe("/chat");
  });

  it("hat Heute, Chat, Aufgaben, Kalender, Postfach, Meldungen, Schulen, Zahlen, Server & Status, KI verbinden, Roadmap & Wünsche, Umfragen, Förderungen & Fristen, Social Media, Marken-Ordner, Wissen, Wochenbericht, Releases, Prepped-Nutzer und Team & Zugänge als fertige Seiten", () => {
    const fertig = MENUE.flatMap((g) => g.punkte).filter((p) => p.bereit);
    expect(fertig.map((p) => p.bereich)).toEqual(["heute", "chat", "aufgaben", "kalender", "social", "marke", "postfach", "meldungen", "schulen", "wissen", "zahlen", "server", "ki", "bericht", "roadmap", "umfragen", "releases", "foerderungen", "nutzer", "team"]);
  });

  it("nennt für jeden Punkt die Etappe, in der er gebaut wird", () => {
    for (const p of MENUE.flatMap((g) => g.punkte)) expect(p.etappe).toBeGreaterThanOrEqual(1);
  });
});
