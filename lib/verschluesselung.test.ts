import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { entschluessele, schluesselDa, verschluessele, VerschluesselungFehler } from "@/lib/verschluesselung";

const schluessel = randomBytes(32).toString("base64");
const anderer = randomBytes(32).toString("base64");

describe("Verschlüsselung (AES-256-GCM)", () => {
  it("gibt den Text nach dem Entschlüsseln unverändert zurück (auch mit Umlauten)", () => {
    const klar = JSON.stringify({ refresh: "1//geheim-ÄÖÜß", zugriff: "ya29.abc" });
    const chiffre = verschluessele(klar, schluessel);
    expect(entschluessele(chiffre, schluessel)).toBe(klar);
  });

  it("speichert nie Klartext und nimmt bei jeder Verschlüsselung eine neue IV", () => {
    const a = verschluessele("geheim", schluessel);
    const b = verschluessele("geheim", schluessel);
    expect(a).not.toContain("geheim");
    expect(a.startsWith("v1:")).toBe(true);
    expect(a).not.toBe(b);
  });

  it("lehnt einen falschen Schlüssel ab", () => {
    const chiffre = verschluessele("geheim", schluessel);
    expect(() => entschluessele(chiffre, anderer)).toThrow(VerschluesselungFehler);
  });

  it("erkennt einen veränderten Wert", () => {
    const chiffre = verschluessele("geheim", schluessel);
    const roh = Buffer.from(chiffre.slice(3), "base64");
    roh[roh.length - 1] = (roh[roh.length - 1] ?? 0) ^ 1;
    expect(() => entschluessele(`v1:${roh.toString("base64")}`, schluessel)).toThrow(/Entschlüsseln nicht möglich/);
    expect(() => entschluessele("v1:abc", schluessel)).toThrow(/beschädigt/);
    expect(() => entschluessele("klartext", schluessel)).toThrow(/nicht verschlüsselt/);
  });

  it("wirft ohne gültigen Schlüssel einen Fehler, statt im Klartext zu speichern", () => {
    expect(() => verschluessele("geheim", undefined)).toThrow(/fehlt/);
    expect(() => verschluessele("geheim", "zu-kurz")).toThrow(/32 Bytes/);
    expect(schluesselDa(undefined)).toBe(false);
    expect(schluesselDa("zu-kurz")).toBe(false);
    expect(schluesselDa(schluessel)).toBe(true);
  });
});
