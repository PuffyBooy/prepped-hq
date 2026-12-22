import { createHash, randomBytes } from "node:crypto";

/**
 * Tokens der KI-Verbindungen: 32 zufällige Bytes mit gut erkennbarem Anfang (so findet ein Secret-Scanner sie und niemand
 * hält sie für etwas anderes). In der Datenbank liegt NUR der SHA-256-Hash (wie bei Einladungen, lib/token.ts).
 */
export type TokenArt = "zugriff" | "refresh" | "code" | "upload" | "abholen";
const VORSATZ: Record<TokenArt, string> = { zugriff: "hqa_", refresh: "hqr_", code: "hqc_", upload: "hqu_", abholen: "hqd_" };

export const tokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");

export function neuesToken(art: TokenArt): { token: string; hash: string } {
  const token = `${VORSATZ[art]}${randomBytes(32).toString("base64url")}`;
  return { token, hash: tokenHash(token) };
}
