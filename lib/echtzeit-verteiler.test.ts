import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Verteiler, type Abonnent } from "@/lib/echtzeit-verteiler";

type Eingang = { typ: string; daten: unknown };

function abo(kontoId: string, darfOnline = true): Abonnent & { eingang: Eingang[]; zu: boolean } {
  const eingang: Eingang[] = [];
  const a = {
    kontoId,
    darfOnline,
    eingang,
    zu: false,
    senden: (typ: string, daten: unknown) => eingang.push({ typ, daten }),
    schliessen: () => {
      a.zu = true;
    },
  };
  return a;
}

describe("Echtzeit-Verteiler", () => {
  let v: Verteiler;
  beforeEach(() => {
    vi.useFakeTimers();
    v = new Verteiler(5000, 3);
  });
  afterEach(() => {
    v.stoppen();
    vi.useRealTimers();
  });

  it("schickt ein Ereignis nur an die genannte Person, nicht an andere", () => {
    const mia = abo("mia");
    const jonas = abo("jonas");
    v.abonnieren(mia);
    v.abonnieren(jonas);
    mia.eingang.length = 0;
    jonas.eingang.length = 0;
    expect(v.verteilen({ bereich: "benachrichtigung", id: "n1", empfaenger: ["jonas"] })).toBe(1);
    expect(jonas.eingang).toEqual([{ typ: "benachrichtigung", daten: { id: "n1" } }]);
    expect(mia.eingang).toEqual([]);
  });

  it("erreicht alle offenen Tabs der Person", () => {
    const a = abo("mia");
    const b = abo("mia");
    v.abonnieren(a);
    v.abonnieren(b);
    a.eingang.length = 0;
    b.eingang.length = 0;
    expect(v.verteilen({ bereich: "benachrichtigung", empfaenger: ["mia"] })).toBe(2);
  });

  it("„alle“ geht an alle Verbundenen", () => {
    const a = abo("a");
    const b = abo("b");
    v.abonnieren(a);
    v.abonnieren(b);
    expect(v.verteilen({ bereich: "x", empfaenger: "alle" })).toBe(2);
  });

  it("an jemanden ohne offene Verbindung geht nichts (er holt den Stand beim nächsten Laden)", () => {
    expect(v.verteilen({ bereich: "benachrichtigung", empfaenger: ["niemand"] })).toBe(0);
  });

  it("meldet online sofort und offline erst nach der Schonfrist (Neuladen flackert nicht)", () => {
    const beobachter = abo("beobachter");
    v.abonnieren(beobachter);
    beobachter.eingang.length = 0;

    const tab = abo("jonas");
    const ab = v.abonnieren(tab);
    expect(beobachter.eingang).toEqual([{ typ: "online", daten: { konto: "jonas", an: true } }]);
    expect(v.onlineIds()).toContain("jonas");

    ab.beenden();
    vi.advanceTimersByTime(4000);
    expect(beobachter.eingang).toHaveLength(1); // noch kein „offline“
    // Neuladen: neue Verbindung innerhalb der Schonfrist
    v.abonnieren(abo("jonas"));
    vi.advanceTimersByTime(10_000);
    expect(beobachter.eingang).toHaveLength(1);
    expect(v.onlineIds()).toContain("jonas");
  });

  it("meldet offline, wenn die letzte Verbindung weg ist und keine neue kommt", () => {
    const beobachter = abo("beobachter");
    v.abonnieren(beobachter);
    const ab = v.abonnieren(abo("jonas"));
    beobachter.eingang.length = 0;
    ab.beenden();
    vi.advanceTimersByTime(5001);
    expect(beobachter.eingang).toEqual([{ typ: "online", daten: { konto: "jonas", an: false } }]);
    expect(v.onlineIds()).not.toContain("jonas");
  });

  it("bleibt online, solange noch ein zweiter Tab offen ist", () => {
    const beobachter = abo("beobachter");
    v.abonnieren(beobachter);
    const erster = v.abonnieren(abo("jonas"));
    v.abonnieren(abo("jonas"));
    beobachter.eingang.length = 0;
    erster.beenden();
    vi.advanceTimersByTime(20_000);
    expect(beobachter.eingang).toEqual([]);
  });

  it("sagt Externen nicht, wer online ist", () => {
    const extern = abo("sarah", false);
    v.abonnieren(extern);
    v.abonnieren(abo("jonas"));
    expect(extern.eingang.filter((e) => e.typ === "online")).toEqual([]);
  });

  it("schließt den ältesten Strom, wenn eine Person zu viele Tabs öffnet", () => {
    const tabs = [abo("mia"), abo("mia"), abo("mia"), abo("mia")];
    for (const t of tabs) v.abonnieren(t);
    expect(tabs.map((t) => t.zu)).toEqual([true, false, false, false]);
  });

  it("trennen beendet alle Verbindungen einer Person (z. B. Konto gesperrt)", () => {
    const a = abo("mia");
    const b = abo("jonas");
    v.abonnieren(a);
    v.abonnieren(b);
    v.trennen("mia");
    expect(a.zu).toBe(true);
    expect(b.zu).toBe(false);
  });
});
