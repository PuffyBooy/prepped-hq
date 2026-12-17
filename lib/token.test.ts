import { describe, expect, it } from "vitest";
import { EINLADUNG_TAGE, einladungGueltigBis, neuerToken, tokenHash } from "@/lib/token";

describe("Einladungs-Token", () => {
  it("ist lang und zufällig, der Hash passt zum Token", () => {
    const a = neuerToken();
    const b = neuerToken();
    expect(a.token.length).toBeGreaterThanOrEqual(43);
    expect(a.token).not.toBe(b.token);
    expect(tokenHash(a.token)).toBe(a.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("der Hash verrät den Token nicht", () => {
    const { token, hash } = neuerToken();
    expect(hash).not.toContain(token);
  });

  it("Einladungen gelten 7 Tage", () => {
    expect(EINLADUNG_TAGE).toBe(7);
    const ab = new Date("2026-12-17T10:00:00Z");
    expect(einladungGueltigBis(ab).toISOString()).toBe("2026-12-24T10:00:00.000Z");
  });
});
