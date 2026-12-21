import { describe, expect, it } from "vitest";
import { rangeLesen } from "./range";

describe("Range-Anfragen für Videos", () => {
  it("ohne Kopfzeile oder bei Unlesbarem kommt die ganze Datei", () => {
    expect(rangeLesen(null, 1000)).toBeNull();
    expect(rangeLesen("bytes=0-1,5-9", 1000)).toBeNull();
    expect(rangeLesen("zeilen=1-2", 1000)).toBeNull();
  });
  it("liest von-bis, offenes Ende und die letzten Bytes", () => {
    expect(rangeLesen("bytes=0-99", 1000)).toEqual({ von: 0, bis: 99 });
    expect(rangeLesen("bytes=500-", 1000)).toEqual({ von: 500, bis: 999 });
    expect(rangeLesen("bytes=-100", 1000)).toEqual({ von: 900, bis: 999 });
    expect(rangeLesen("bytes=900-5000", 1000)).toEqual({ von: 900, bis: 999 });
  });
  it("ein Bereich hinter dem Ende der Datei ist ungültig", () => {
    expect(rangeLesen("bytes=1000-1100", 1000)).toBe("ungueltig");
    expect(rangeLesen("bytes=50-10", 1000)).toBe("ungueltig");
  });
});
