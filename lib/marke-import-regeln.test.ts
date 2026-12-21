import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sammeln } from "./marke-import-regeln";

function ordner() {
  const w = mkdtempSync(join(tmpdir(), "stilguide-"));
  for (const d of ["01-marke", "03-video-beispiele", "04-standbilder"]) mkdirSync(join(w, d));
  const f = (p: string) => writeFileSync(join(w, p), "x");
  f("01-marke/logo-zeichen-profilbild.png");
  f("01-marke/logo-zeichen-auf-hell.svg");
  f("03-video-beispiele/stil-retro-arcade_100-woerter.mp4");
  f("04-standbilder/retro-arcade_1-einstieg.jpg");
  f("04-standbilder/kontaktbogen_handy-pov.jpg");
  f("04-standbilder/ALT_video-stile-uebersicht_figur-mit-gesicht-nicht-mehr-verwenden.png");
  return w;
}

describe("Marken-Import: was kommt in den Ordner", () => {
  it("nimmt PNG, Videos und Standbilder, aber kein SVG und nichts „ALT_“", () => {
    const l = sammeln(ordner());
    expect(l.map((e) => e.motiv)).toEqual([
      "Marke: logo zeichen profilbild",
      "Stil: Retro-Arcade (Beispielvideo: 100 woerter)",
      "Stil: Handy-POV, Kontaktbogen",
      "Stil: Retro-Arcade, Standbild Einstieg",
    ]);
  });
  it("Beispielvideos tragen Stil und Thema für die Videodatenbank ein", () => {
    const v = sammeln(ordner()).find((e) => e.motiv.startsWith("Stil: Retro-Arcade (Beispielvideo"));
    expect(v?.stil).toBe("Retro-Arcade");
    expect(v?.thema).toBe("100 woerter");
  });
  it("Videos und Standbilder gehören zu TikTok, Logos zu Instagram", () => {
    const l = sammeln(ordner());
    expect(l[0]?.kanal).toBe("instagram");
    expect(l.slice(1).every((e) => e.kanal === "tiktok")).toBe(true);
  });
  it("ein fehlender Ordner ergibt eine leere Liste statt eines Fehlers", () => {
    expect(sammeln(join(tmpdir(), "gibt-es-nicht-xyz"))).toEqual([]);
  });
});
