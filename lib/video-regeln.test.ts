import { describe, expect, it } from "vitest";
import { VIDEO_STATUS, istVideoStatus, videoUnbeschrieben } from "./social-regeln";
import { videoBeschreibenEingabe, markeHochladenEingabe } from "./social-schemas";
import { AUTO_AKTIONEN } from "./ki/automatik-regeln";

describe("Videodatenbank: Regeln", () => {
  it("ein Video ohne Thema oder Stil ist unbeschrieben", () => {
    expect(videoUnbeschrieben({ thema: "", stil: "Retro-Arcade" })).toBe(true);
    expect(videoUnbeschrieben({ thema: "Schlaf", stil: "  " })).toBe(true);
    expect(videoUnbeschrieben({ thema: "Schlaf", stil: "Handy-POV" })).toBe(false);
  });
  it("nur bekannte Stände", () => {
    expect(VIDEO_STATUS.every(istVideoStatus)).toBe(true);
    expect(istVideoStatus("geloescht")).toBe(false);
    expect(videoBeschreibenEingabe.safeParse({ id: "7f3c1c0e-8f1e-4a55-9a58-0d3c2d9d2a11", status: "geloescht" }).success).toBe(false);
  });
  it("beim Beschreiben ist jedes Feld freiwillig, zu lange Skripte werden abgelehnt", () => {
    const id = "7f3c1c0e-8f1e-4a55-9a58-0d3c2d9d2a11";
    expect(videoBeschreibenEingabe.safeParse({ id, thema: "Schlaf" }).success).toBe(true);
    expect(videoBeschreibenEingabe.safeParse({ id, skript: "x".repeat(4001) }).success).toBe(false);
  });
  it("beim Hochladen sind die Video-Felder freiwillig", () => {
    expect(markeHochladenEingabe.safeParse({ motiv: "Schlaf-Video", art: "video", kanal: "tiktok", lizenz: "eigen" }).success).toBe(true);
  });
  it("die KI darf Videos beschreiben (Automatik-Aktion), aber nichts posten oder freigeben", () => {
    expect(AUTO_AKTIONEN.map((a) => a.werkzeug)).toContain("video_beschreiben");
    expect(AUTO_AKTIONEN.some((a) => /posten|freigeben|veroeffentlichen/.test(a.werkzeug))).toBe(false);
  });
});
