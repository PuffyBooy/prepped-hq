import { describe, expect, it } from "vitest";
import { angekuendigtZuGross, curlBeispiel, UPLOAD_MINUTEN, uploadAdresse, uploadLaeuftAb, uploadNutzbar } from "./upload-regeln";

describe("Hochlade-Link der KI: Regeln", () => {
  it("baut die Adresse ohne doppelten Schrägstrich", () => {
    expect(uploadAdresse("https://team.prepped.at/", "hqu_abc")).toBe("https://team.prepped.at/api/video-upload/hqu_abc");
  });
  it("das curl-Beispiel schickt die Datei als PUT-Rumpf", () => {
    const b = curlBeispiel("https://team.prepped.at/api/video-upload/hqu_abc");
    expect(b).toContain("-X PUT");
    expect(b).toContain("--data-binary @");
    expect(b).toContain("https://team.prepped.at/api/video-upload/hqu_abc");
  });
  it("der Link läuft nach 30 Minuten ab und gilt nur einmal", () => {
    const jetzt = new Date("2026-12-21T20:00:00Z");
    const bis = uploadLaeuftAb(jetzt);
    expect(bis.getTime() - jetzt.getTime()).toBe(UPLOAD_MINUTEN * 60_000);
    expect(uploadNutzbar({ bis, benutztAm: null }, jetzt)).toBe(true);
    expect(uploadNutzbar({ bis, benutztAm: jetzt }, jetzt)).toBe(false);
    expect(uploadNutzbar({ bis, benutztAm: null }, new Date(bis.getTime() + 1))).toBe(false);
  });
  it("eine angekündigte Größe über dem Limit wird gleich abgewiesen", () => {
    expect(angekuendigtZuGross("400000000", 300 * 1024 * 1024)).toBe(true);
    expect(angekuendigtZuGross("1000", 300 * 1024 * 1024)).toBe(false);
    expect(angekuendigtZuGross(null, 300 * 1024 * 1024)).toBe(false);
  });
});
