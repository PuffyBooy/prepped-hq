import { describe, expect, it } from "vitest";
import { AUTO_AKTIONEN, autoAusWert, BREMSE_PRO_STUNDE, entscheide } from "./automatik-regeln";

describe("Automatik: entscheide", () => {
  it("fragen ergibt einen Entwurf", () => expect(entscheide({ stufe: "fragen", pausiert: false, anzahlLetzteStunde: 0 }).was).toBe("entwurf"));
  it("automatisch führt aus", () => expect(entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: 3 }).was).toBe("ausfuehren"));
  it("aus weist ab", () => expect(entscheide({ stufe: "aus", pausiert: false, anzahlLetzteStunde: 0 }).was).toBe("abweisen"));
  it("Pause weist auch Entwürfe ab", () => expect(entscheide({ stufe: "fragen", pausiert: true, anzahlLetzteStunde: 0 }).was).toBe("abweisen"));
  it("die Bremse macht aus automatisch einen Entwurf", () => {
    expect(entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: BREMSE_PRO_STUNDE - 1 }).was).toBe("ausfuehren");
    const e = entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: BREMSE_PRO_STUNDE });
    expect(e.was).toBe("entwurf");
    expect(e.grund).toContain("Bremse");
  });
});

describe("Automatik: autoAusWert", () => {
  it("ignoriert Unbekanntes und Kaputtes", () => {
    expect(autoAusWert({ aufgabe_anlegen: "auto", mail_senden: "auto", aufgabe_aendern: "oft" })).toEqual({ aufgabe_anlegen: "auto" });
    expect(autoAusWert(null)).toEqual({});
    expect(autoAusWert([1])).toEqual({});
  });
});

describe("Automatik: Aktionen", () => {
  it("termin_anlegen ist auto-fähig, ein Chat-Werkzeug ist es nie (Chat wird nur als Entwurf bestätigt)", () => {
    expect(AUTO_AKTIONEN.map((a) => a.werkzeug)).toContain("termin_anlegen");
    expect(autoAusWert({ termin_anlegen: "auto", chat_nachricht_entwerfen: "auto" })).toEqual({ termin_anlegen: "auto" });
    expect(AUTO_AKTIONEN.some((a) => /chat|senden|mail/.test(a.werkzeug))).toBe(false);
  });
});
