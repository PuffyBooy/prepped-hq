import { describe, expect, it } from "vitest";
import { AUTO_AKTIONEN, autoAktion, autoAusWert, BREMSE_PRO_STUNDE, entscheide, STANDARD_AUTO, vorgabeStufe } from "./automatik-regeln";
import { WERKZEUGE } from "./werkzeuge";
import { kiBereich } from "./regeln";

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
  it("termin_anlegen ist auto-fähig; Senden, Veröffentlichen, Löschen, Einladen und Rechte sind es nie (nurFragen)", () => {
    const autoFaehig = AUTO_AKTIONEN.filter((a) => !a.nurFragen && !a.eigenwahl).map((a) => a.werkzeug);
    expect(autoFaehig).toContain("termin_anlegen");
    expect(autoFaehig).toContain("termin_aendern");
    expect(autoAusWert({ termin_anlegen: "auto", chat_nachricht_entwerfen: "auto" })).toEqual({ termin_anlegen: "auto" });
    for (const w of autoFaehig) expect(w, w).not.toMatch(/senden|veroeffentl|loesch|einlad|zugang|recht_aendern/);
    for (const w of ["postfach_antwort_senden", "postfach_gespraech_loeschen", "social_post_loeschen", "chat_nachricht_senden", "chat_nachricht_loeschen", "aufgabe_loeschen", "termin_loeschen", "wissen_seite_loeschen", "frist_loeschen", "antrag_loeschen", "team_einladen", "postfach_adresse_anlegen", "postfach_adresse_loeschen", "team_einladung_zurueckziehen", "team_zugang_geben", "team_zugang_entziehen", "rolle_recht_aendern", "rolle_anlegen", "einrichtung_vorlage_speichern", "postfach_mail_senden", "team_person_sperren", "team_person_bearbeiten", "team_person_abmelden", "team_person_entsperren", "team_person_rolle_aendern", "team_person_zugriff_bis"]) {
      expect(autoAktion(w), w).toMatchObject({ nurFragen: true });
    }
  });
});

describe("Automatik: Posten ist Alex' Wahl (eigenwahl)", () => {
  it("social_veroeffentlichen darf auf „auto“ gestellt werden, wird gespeichert und gilt", () => {
    expect(autoAktion("social_veroeffentlichen")).toMatchObject({ eigenwahl: true });
    expect(autoAktion("social_veroeffentlichen")?.nurFragen).not.toBe(true);
    expect(autoAusWert({ social_veroeffentlichen: "auto" })).toEqual({ social_veroeffentlichen: "auto" });
    expect(entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: 0, nurFragen: false }).was).toBe("ausfuehren");
  });
  it("aber nie von allein: Start „fragen“ und jede Voreinstellung (auch „Viel selbst“) lässt es auf fragen", () => {
    const a = autoAktion("social_veroeffentlichen")!;
    for (const v of ["vorsichtig", "ausgewogen", "viel"] as const) expect(vorgabeStufe(v, a), v).toBe("fragen");
    expect(STANDARD_AUTO).toBe("fragen");
  });
  it("Pause und Bremse gelten auch hier", () => {
    expect(entscheide({ stufe: "auto", pausiert: true, anzahlLetzteStunde: 0 }).was).toBe("abweisen");
    expect(entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: 99 }).was).toBe("entwurf");
  });
});

describe("Automatik: nurFragen wird am Server erzwungen", () => {
  const basis = { pausiert: false, anzahlLetzteStunde: 0, nurFragen: true };
  it("nie „ausfuehren“, auch nicht bei gespeicherter Stufe „auto“ und leerer Bremse", () => {
    const e = entscheide({ ...basis, stufe: "auto" });
    expect(e.was).toBe("entwurf");
    expect(e.grund).toMatch(/Bestätigung/);
  });
  it("fragen ergibt einen Entwurf, aus und Pause weisen ab", () => {
    expect(entscheide({ ...basis, stufe: "fragen" }).was).toBe("entwurf");
    expect(entscheide({ ...basis, stufe: "aus" }).was).toBe("abweisen");
    expect(entscheide({ ...basis, stufe: "fragen", pausiert: true }).was).toBe("abweisen");
    expect(entscheide({ ...basis, stufe: "auto", pausiert: true }).was).toBe("abweisen");
  });
  it("ohne nurFragen bleibt „auto“ automatisch", () => expect(entscheide({ stufe: "auto", pausiert: false, anzahlLetzteStunde: 0, nurFragen: false }).was).toBe("ausfuehren"));
  it("ein gespeichertes „auto“ für eine solche Aktion wird beim Lesen verworfen (dann gilt „fragen“), „aus“ und „fragen“ bleiben", () => {
    expect(autoAusWert({ aufgabe_loeschen: "auto", team_einladen: "aus", frist_loeschen: "fragen", frist_anlegen: "auto" })).toEqual({ team_einladen: "aus", frist_loeschen: "fragen", frist_anlegen: "auto" });
  });
  it("UI und Server arbeiten aus derselben Liste: nurFragen in AUTO_AKTIONEN = nurFragen am Werkzeug, jedes schreibende Werkzeug steht in der Liste", () => {
    for (const w of WERKZEUGE) {
      if (w.art !== "schreiben") { expect(autoAktion(w.name), w.name).toBeUndefined(); continue; }
      const a = autoAktion(w.name);
      expect(a, `${w.name} fehlt in AUTO_AKTIONEN`).toBeDefined();
      expect(a?.nurFragen === true, w.name).toBe(w.nurFragen === true);
      expect(a?.eigenwahl === true, w.name).toBe(w.eigenwahl === true);
      expect(a?.bereich, w.name).toBe(w.bereich);
    }
    // jedes nurFragen-Werkzeug steht NICHT unter den auto-fähigen
    const autoFaehig = new Set(AUTO_AKTIONEN.filter((a) => !a.nurFragen).map((a) => a.werkzeug));
    for (const w of WERKZEUGE.filter((x) => x.nurFragen)) {
      expect(autoFaehig.has(w.name), w.name).toBe(false);
      expect(w.art, w.name).toBe("schreiben");
      expect(typeof w.vorschau, `${w.name} braucht eine Vorschau (der Mensch sieht, was passiert)`).toBe("function");
    }
    expect(AUTO_AKTIONEN.every((a) => kiBereich(a.bereich) !== undefined)).toBe(true);
  });
  it("es gibt keine Werkzeuge für Prepped-Nutzer, Notfall-Einsicht, Schlüssel, 2FA, KI-Einstellungen oder das KI-Protokoll", () => {
    for (const w of WERKZEUGE) expect(w.name, w.name).not.toMatch(/nutzer|notfall|passwort|schluessel|token|2fa|passkey|automatik|pause|protokoll|owner/);
  });
});

describe("Voreinstellungen", () => {
  it("nurFragen steht in jeder Voreinstellung auf fragen", async () => {
    const { AUTO_AKTIONEN, vorgabeStufe } = await import("./automatik-regeln");
    for (const v of ["vorsichtig", "ausgewogen", "viel"] as const)
      for (const a of AUTO_AKTIONEN.filter((x) => x.nurFragen)) expect(vorgabeStufe(v, a)).toBe("fragen");
  });
  it("erkennt die gesetzte Voreinstellung wieder", async () => {
    const { AUTO_AKTIONEN, vorgabeStufe, vorgabeErkennen } = await import("./automatik-regeln");
    for (const v of ["vorsichtig", "ausgewogen", "viel"] as const)
      expect(vorgabeErkennen(Object.fromEntries(AUTO_AKTIONEN.map((a) => [a.werkzeug, vorgabeStufe(v, a)])))).toBe(v);
    expect(vorgabeErkennen({ aufgabe_anlegen: "aus" })).toBeNull();
  });
});
