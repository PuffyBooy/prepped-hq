import { describe, expect, it } from "vitest";
import { passwortStaerke } from "@/lib/passwort-staerke";

describe("Passwort-Stärke", () => {
  it("leer = 0", () => expect(passwortStaerke("")).toBe(0));
  it("kurz ist höchstens schwach", () => expect(passwortStaerke("abc")).toBe(1));
  it("lang, gemischt und mit Zahl ist stark", () => expect(passwortStaerke("Sonne-Mond-Sterne-42")).toBe(4));
  it("lang, aber nur Kleinbuchstaben ist mittel", () => expect(passwortStaerke("langeswortohnezahl")).toBe(2));
});
