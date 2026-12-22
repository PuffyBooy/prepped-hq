import { describe, expect, it } from "vitest";
import { medienLinkUrl, medienTokenMachen, medienTokenPruefen, MEDIEN_LINK_MINUTEN, uploadLinkUrl, uploadTokenMachen, uploadTokenPruefen } from "./medien-link";

const id = "7f3c1c0e-8f1e-4a55-9a58-0d3c2d9d2a11";
const jetzt = new Date("2026-12-23T10:00:00Z");

describe("Social-Medien-Link für Buffer", () => {
  it("gilt für genau diese Datei bis zum Ablauf", () => {
    const { token, bis } = medienTokenMachen(id, jetzt, "geheim");
    expect(bis.getTime() - jetzt.getTime()).toBe(MEDIEN_LINK_MINUTEN * 60_000);
    expect(medienTokenPruefen(token, jetzt, "geheim")).toBe(id);
    expect(medienTokenPruefen(token, new Date(bis.getTime() - 1000), "geheim")).toBe(id);
    expect(medienTokenPruefen(token, new Date(bis.getTime() + 1000), "geheim")).toBeNull();
  });
  it("falsches Geheimnis, geänderte Datei oder Frist, Unsinn und leeres Geheimnis werden abgelehnt", () => {
    const { token } = medienTokenMachen(id, jetzt, "geheim");
    expect(medienTokenPruefen(token, jetzt, "anders")).toBeNull();
    expect(medienTokenPruefen(token.replace(id, "7f3c1c0e-8f1e-4a55-9a58-0d3c2d9d2a12"), jetzt, "geheim")).toBeNull();
    const [d, bis, sig] = token.split(".");
    expect(medienTokenPruefen(`${d}.${Number(bis) + 3600}.${sig}`, jetzt, "geheim")).toBeNull();
    expect(medienTokenPruefen("quatsch", jetzt, "geheim")).toBeNull();
    expect(medienTokenPruefen(token, jetzt, "")).toBeNull();
    expect(() => medienTokenMachen(id, jetzt, "")).toThrow();
  });
  it("baut die Adresse aus HQ_URL", () => expect(medienLinkUrl("https://team.prepped.at/", "abc")).toBe("https://team.prepped.at/api/social-medien/abc"));
});

describe("Social-Hochlade-Link für die KI", () => {
  const konto = "11111111-2222-4333-8444-555555555555";
  it("gilt für genau diesen Post und diese Person bis zum Ablauf", () => {
    const { token, bis } = uploadTokenMachen(id, konto, jetzt, "geheim");
    expect(uploadTokenPruefen(token, jetzt, "geheim")).toEqual({ postId: id, kontoId: konto });
    expect(uploadTokenPruefen(token, new Date(bis.getTime() + 1000), "geheim")).toBeNull();
    expect(uploadTokenPruefen(token, jetzt, "anders")).toBeNull();
    expect(uploadTokenPruefen(token.replace(konto, "99999999-2222-4333-8444-555555555555"), jetzt, "geheim")).toBeNull();
    expect(uploadTokenPruefen("quatsch", jetzt, "geheim")).toBeNull();
    expect(uploadLinkUrl("https://team.prepped.at/", "abc")).toBe("https://team.prepped.at/api/social-upload/abc");
  });
  it("ein Abhol-Link für Buffer taugt nicht als Hochlade-Link und umgekehrt", () => {
    const abhol = medienTokenMachen(id, jetzt, "geheim").token;
    expect(uploadTokenPruefen(abhol, jetzt, "geheim")).toBeNull();
    expect(medienTokenPruefen(uploadTokenMachen(id, konto, jetzt, "geheim").token, jetzt, "geheim")).toBeNull();
  });
});
