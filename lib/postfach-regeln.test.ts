import { describe, expect, it } from "vitest";
import {
  adresseSichtbar, antwortBetreff, betreffSauber, darfAdressenVerwalten, gespraechZuordnen, kuerzeAdresse, lokalTeilFehler, messageIdListe,
  messageIdNormal, seitenSatz, wartezeitText, zugriffMoeglich,
} from "@/lib/postfach-regeln";

describe("Adressen kürzen", () => {
  it("zeigt nur den ersten Buchstaben und die Domain", () => {
    expect(kuerzeAdresse("martina.k@gmx.at")).toBe("m•••@gmx.at");
    expect(kuerzeAdresse("t@bildung.gv.at")).toBe("t•••@bildung.gv.at");
  });
  it("macht aus etwas ohne @ nur Punkte und aus leer nichts", () => {
    expect(kuerzeAdresse("kaputt")).toBe("•••");
    expect(kuerzeAdresse("")).toBe("");
  });
});

describe("Wer sieht welche Adresse", () => {
  it("normale Adressen: nur mit Zugriffs-Eintrag", () => {
    expect(adresseSichtbar("support@prepped.at", true, false)).toBe(true);
    expect(adresseSichtbar("support@prepped.at", false, true)).toBe(false);
  });
  it("alex@ sieht nur der Owner mit Eintrag, nie ein Admin", () => {
    expect(adresseSichtbar("alex@prepped.at", true, true)).toBe(true);
    expect(adresseSichtbar("ALEX@prepped.at", true, false)).toBe(false);
    expect(adresseSichtbar("alex@prepped.at", false, true)).toBe(false);
  });
  it("alex@ lässt sich nur Konten des Owners eintragen", () => {
    expect(zugriffMoeglich("alex@prepped.at", false)).toBe(false);
    expect(zugriffMoeglich("alex@prepped.at", true)).toBe(true);
    expect(zugriffMoeglich("mia@prepped.at", false)).toBe(true);
  });
  it("Adressen verwalten dürfen nur Owner und Admin", () => {
    expect(["owner", "admin"].every(darfAdressenVerwalten)).toBe(true);
    for (const r of ["support", "entwicklung", "social", "extern", "lesen", null]) expect(darfAdressenVerwalten(r)).toBe(false);
  });
});

describe("Neue Adresse prüfen", () => {
  it("lässt normale Namen zu", () => {
    for (const l of ["mia", "hello", "max.mustermann", "team-eins", "a1"]) expect(lokalTeilFehler(l)).toBeNull();
  });
  it("lehnt Leeres, Sonderzeichen, Großbuchstaben-Reste und Reserviertes ab", () => {
    for (const l of ["", " ", "Mia Berger", "mia@x", ".mia", "mia.", "mi..a", "äö", "a".repeat(41)]) expect(lokalTeilFehler(l)).not.toBeNull();
    for (const l of ["postmaster", "abuse", "ADMIN", "noreply"]) expect(lokalTeilFehler(l)).toMatch(/reserviert/);
  });
});

describe("Mails Gesprächen zuordnen (Message-ID, In-Reply-To)", () => {
  it("normalisiert Message-IDs", () => {
    expect(messageIdNormal("<ABC@Mail.Example>")).toBe("abc@mail.example");
    expect(messageIdNormal(null)).toBe("");
    expect(messageIdListe("<a@x> <b@x>  <a@x>")).toEqual(["a@x", "b@x"]);
    expect(messageIdListe(["<a@x>", "<b@x>"])).toEqual(["a@x", "b@x"]);
  });
  const bekannt = (karte: Record<string, string>) => (id: string) => karte[id] ?? null;
  it("nimmt zuerst In-Reply-To", () => {
    expect(gespraechZuordnen({ messageId: "n@x", inReplyTo: ["a@x"], references: ["b@x"] }, bekannt({ "a@x": "G1", "b@x": "G2" }))).toBe("G1");
  });
  it("fällt auf References zurück, die jüngste zuerst", () => {
    expect(gespraechZuordnen({ messageId: "n@x", inReplyTo: [], references: ["alt@x", "neu@x"] }, bekannt({ "alt@x": "G1", "neu@x": "G2" }))).toBe("G2");
  });
  it("macht ohne Treffer ein neues Gespräch, auch bei gleichem Betreff", () => {
    expect(gespraechZuordnen({ messageId: "n@x", inReplyTo: [], references: [] }, bekannt({}))).toBeNull();
    expect(gespraechZuordnen({ messageId: "n@x", inReplyTo: ["fremd@x"], references: [] }, bekannt({ "a@x": "G1" }))).toBeNull();
  });
});

describe("Betreff und Anzeige", () => {
  it("entfernt Re:, AW: und Fwd:", () => {
    expect(betreffSauber("Re: AW: Frage zur Klasse")).toBe("Frage zur Klasse");
    expect(betreffSauber("  ")).toBe("(ohne Betreff)");
    expect(antwortBetreff("RE: Re: Hallo")).toBe("Re: Hallo");
  });
  it("schreibt Wartezeiten kurz", () => {
    expect(wartezeitText(0)).toBe("gerade eben");
    expect(wartezeitText(5)).toBe("5 Std.");
    expect(wartezeitText(72)).toBe("3 Tage");
  });
  it("sagt in einem Satz, was los ist", () => {
    expect(seitenSatz(0, null)).toBe("Alles beantwortet.");
    expect(seitenSatz(5, 31)).toBe("5 offen, das älteste wartet seit 31 Std.");
    expect(seitenSatz(2, 3)).toBe("2 offen.");
  });
});
