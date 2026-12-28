import { describe, expect, it } from "vitest";
import { MAX_DATEI_BYTES, MAX_VIDEO_BYTES, VIDEO_AUFBEWAHRUNG_TAGE, VIDEO_STATUS, istVideoStatus, videoDateiFaellig, videoUnbeschrieben } from "./social-regeln";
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
  it("die KI darf Videos beschreiben (Automatik-Aktion), aber nichts posten oder freigeben (außer „veröffentlichen“, das Alex selbst auf „Automatisch“ stellen kann; Start und Voreinstellungen = fragen)", () => {
    expect(AUTO_AKTIONEN.map((a) => a.werkzeug)).toContain("video_beschreiben");
    expect(AUTO_AKTIONEN.some((a) => !a.nurFragen && !a.eigenwahl && /posten|freigeben|veroeffentlichen/.test(a.werkzeug))).toBe(false);
  });
  it("Videos dürfen größer sein als Bilder", () => {
    expect(MAX_VIDEO_BYTES).toBeGreaterThan(MAX_DATEI_BYTES);
  });
  it("die Videodatei wird erst nach der Frist und nur bei „Schon gepostet“ gelöscht", () => {
    const tag = 24 * 60 * 60 * 1000, gepostet = new Date("2026-12-21T12:00:00Z");
    const v = { videoStatus: "verwendet", verwendetAm: gepostet, dateiGeloeschtAm: null };
    expect(videoDateiFaellig(v, new Date(gepostet.getTime() + (VIDEO_AUFBEWAHRUNG_TAGE - 1) * tag))).toBe(false);
    expect(videoDateiFaellig(v, new Date(gepostet.getTime() + VIDEO_AUFBEWAHRUNG_TAGE * tag))).toBe(true);
    expect(videoDateiFaellig({ ...v, videoStatus: "bereit" }, new Date(gepostet.getTime() + 99 * tag))).toBe(false);
    expect(videoDateiFaellig({ ...v, videoStatus: "archiv" }, new Date(gepostet.getTime() + 99 * tag))).toBe(false);
    expect(videoDateiFaellig({ ...v, dateiGeloeschtAm: new Date() }, new Date(gepostet.getTime() + 99 * tag))).toBe(false);
  });
});

import { videoVorrat, videoVorratZaehlen, VIDEO_VORRAT_WARNUNG } from "@/lib/social-regeln";

describe("Videovorrat", () => {
  const v = (videoStatus: string, freigabe = "freigegeben", geloescht: Date | null = null, art = "video") => ({ art, videoStatus, freigabe, dateiGeloeschtAm: geloescht });
  it("zählt nur freigegebene, bereite Videos mit Datei; wartende extra", () => {
    expect(videoVorratZaehlen([v("bereit"), v("bereit"), v("bereit", "wartet"), v("verwendet"), v("archiv"), v("bereit", "freigegeben", new Date()), v("bereit", "freigegeben", null, "foto")])).toEqual({ bereit: 2, wartend: 1 });
  });
  it("warnt ab der Grenze und bei leer", () => {
    expect(videoVorrat(VIDEO_VORRAT_WARNUNG + 1).stufe).toBe("ok");
    expect(videoVorrat(VIDEO_VORRAT_WARNUNG).stufe).toBe("knapp");
    expect(videoVorrat(1).text).toContain("1 Video bereit");
    expect(videoVorrat(0, 2)).toEqual({ stufe: "leer", text: expect.stringContaining("2 weitere warten noch auf Freigabe") });
  });
});
