import { describe, expect, it } from "vitest";
import { metrikenZuZahlen, postZahlenLesen, textAnfang } from "./social-zahlen-regeln";

describe("Zahlen aus Buffer", () => {
  it("Instagram/TikTok: views sind Aufrufe, reactions sind Likes", () => {
    const z = metrikenZuZahlen([{ type: "views", value: 145 }, { type: "reactions", value: 3 }, { type: "comments", value: 1 }, { type: "reach", value: 124 }, { type: "saves", value: 2 }, { type: "engagementRate", value: 4.1 }]);
    expect(z).toEqual({ aufrufe: 145, likes: 3, kommentare: 1, reichweite: 124, shares: 0, saves: 2 });
  });
  it("LinkedIn: impressions zählen als Aufrufe", () => {
    expect(metrikenZuZahlen([{ type: "impressions", value: 4 }, { type: "reactions", value: 0 }])?.aufrufe).toBe(4);
  });
  it("ohne Zahlen (noch nicht gemeldet) bleibt null, kaputte Werte werden 0", () => {
    expect(metrikenZuZahlen(null)).toBeNull();
    expect(metrikenZuZahlen([{ type: "views", value: Number.NaN }, { type: "reactions", value: -2 }])).toMatchObject({ aufrufe: 0, likes: 0 });
  });
  it("gespeicherte Zahlen: unbrauchbares JSON gibt null, fremde Felder werden verworfen", () => {
    expect(postZahlenLesen("kaputt")).toBeNull();
    expect(postZahlenLesen(null)).toBeNull();
    expect(postZahlenLesen('{"aufrufe":5,"likes":2,"name":"x"}')).toEqual({ aufrufe: 5, likes: 2, kommentare: 0, reichweite: 0, shares: 0, saves: 0 });
  });
  it("Textanfang: erste nicht leere Zeile, gekürzt", () => {
    expect(textAnfang("\n  Hallo Welt \nzweite")).toBe("Hallo Welt");
    expect(textAnfang("a".repeat(200), 10)).toBe(`${"a".repeat(9)}…`);
  });
});
