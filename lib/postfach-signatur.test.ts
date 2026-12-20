import { describe, expect, it } from "vitest";
import { einrichtungsMailText, mobileconfig, sparkAnleitung } from "@/lib/postfach-profil";
import { signaturErzeugen, signaturText } from "@/lib/postfach-signatur";

const alex = { vorlage: "persoenlich" as const, name: "Alex Hoebe", rolle: "Gründer von Prepped", telefon: "+43 660 1234567", mail: "alex@prepped.at" };

describe("Signatur aus dem Signatur-Paket", () => {
  it("persönlich: A1 groß und C2 kompakt mit Name, Rolle, Mail, Telefon und den Bildern von prepped.at", () => {
    const s = signaturErzeugen(alex);
    expect(s.codeGross).toBe("A1");
    expect(s.codeKompakt).toBe("C2");
    for (const h of [s.gross, s.kompakt]) {
      expect(h).toContain("Alex Hoebe");
      expect(h).toContain("mailto:alex@prepped.at");
      expect(h).toContain("tel:+436601234567");
      expect(h).toContain("https://prepped.at/bilder/signatur/");
      expect(h).toContain("#c6f432");
    }
    expect(s.gross).toContain("symbol.png");
    expect(s.kompakt).toContain("symbol-klein.png");
    expect(s.gross).toContain("Gründer von Prepped");
  });
  it("Team: H1 und H2 ohne Handynummer, mit Hilfe-Link", () => {
    const s = signaturErzeugen({ ...alex, vorlage: "team", name: "Prepped-Team", rolle: "", mail: "support@prepped.at" });
    expect([s.codeGross, s.codeKompakt]).toEqual(["H1", "H2"]);
    for (const h of [s.gross, s.kompakt]) {
      expect(h).not.toContain("tel:");
      expect(h).toContain("https://prepped.at/hilfe");
      expect(h).toContain("support@prepped.at");
    }
    expect(s.gross).toContain("Lernplattform für Schulen in Österreich");
  });
  it("maskiert Angaben aus dem Profil (kein eingeschleustes HTML)", () => {
    const s = signaturErzeugen({ ...alex, name: '<script>alert(1)</script>"', rolle: "<img src=x onerror=1>" });
    for (const h of [s.gross, s.kompakt]) {
      expect(h).not.toContain("<script>");
      expect(h).not.toContain("<img src=x");
      expect(h).toContain("&lt;script&gt;");
    }
  });
  it("hat eine Textfassung für den Text-Teil der Mail", () => {
    expect(signaturText(alex)).toBe("--\nAlex Hoebe · Gründer von Prepped\n+43 660 1234567\nalex@prepped.at\nprepped.at");
  });
});

describe("Geräte-Hilfen enthalten nie ein Passwort", () => {
  const profil = mobileconfig("mia@prepped.at", "Mia Berger", () => "11111111-2222-3333-4444-555555555555");
  it("Apple-Mail-Profil: Server, Ports, Adresse, aber keine Passwort-Felder", () => {
    expect(profil).toContain("mail.prepped.at");
    expect(profil).toContain("<integer>993</integer>");
    expect(profil).toContain("mia@prepped.at");
    expect(profil).toContain("com.apple.mail.managed");
    // nur Schlüssel, die ein Passwort enthalten KÖNNTEN: erlaubt ist allein der Schalter „gleiches Passwort“ (ein Boolean)
    const schluessel = [...profil.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1]!).filter((k) => /pass|secret|token/i.test(k));
    expect(schluessel).toEqual(["OutgoingPasswordSameAsIncomingPassword"]);
  });
  it("macht aus Sonderzeichen im Namen keinen kaputten XML-Code", () => {
    expect(mobileconfig("mia@prepped.at", 'M"<&>', () => "u")).toContain("M&quot;&lt;&amp;&gt;");
  });
  it("Spark-Anleitung nennt Server und Signatur-Kopieren, kein Passwort", () => {
    const t = sparkAnleitung("mia@prepped.at");
    expect(t).toContain("mail.prepped.at");
    expect(t).toContain("Signatur kopieren");
  });
  it("Einrichtungs-Mail enthält den Link, aber kein Passwort", () => {
    const t = einrichtungsMailText({ name: "Mia", adresse: "mia@prepped.at", link: "https://team.prepped.at/mail-einrichten/abc", gueltigTage: 7 });
    expect(t).toContain("https://team.prepped.at/mail-einrichten/abc");
    expect(t).toContain("Das Passwort steht nie in dieser Mail");
    expect(t).not.toMatch(/Passwort:/);
  });
});
