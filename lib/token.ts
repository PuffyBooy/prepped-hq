import { createHash, randomBytes } from "node:crypto";

/**
 * Einladungs-Links: Der Token ist 32 zufällige Bytes (256 Bit) und steht nur im Link. In der Datenbank liegt nur
 * sein SHA-256-Hash (docs/ARCHITEKTUR.md, Tabelle `einladung`): Wer die Datenbank liest, kann keine Einladung einlösen.
 */
export function neuerToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: tokenHash(token) };
}

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Einladungen gelten 7 Tage (docs/PLAN.md, Etappe 1) */
export const EINLADUNG_TAGE = 7;

export function einladungGueltigBis(ab: Date = new Date()): Date {
  return new Date(ab.getTime() + EINLADUNG_TAGE * 24 * 60 * 60 * 1000);
}
