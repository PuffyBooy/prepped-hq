import { describe, expect, it } from "vitest";
import { deutsch } from "./anmelde-text";

describe("deutsch (Anmelde-Fehler)", () => {
  it("unterscheidet falsches Passwort, zu langes Passwort und fremde Adresse", () => {
    expect(deutsch({ code: "INVALID_EMAIL_OR_PASSWORD" }, "x")).toContain("stimmt nicht");
    expect(deutsch({ code: "PASSWORD_TOO_LONG" }, "x")).toContain("zu lang");
    expect(deutsch({ code: "INVALID_ORIGIN" }, "x")).toContain("fremden Adresse");
    expect(deutsch({ status: 429 }, "x")).toContain("Zu viele");
  });
});
