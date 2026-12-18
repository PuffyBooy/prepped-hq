import { createHmac } from "node:crypto";

/** Einmal-Code (TOTP, RFC 6238: SHA-1, 6 Stellen, 30 Sekunden) aus dem Schlüssel einer Authenticator-App – nur für Tests */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Dekodieren(text: string): Buffer {
  const sauber = text.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = "";
  for (const zeichen of sauber) {
    const wert = ALPHABET.indexOf(zeichen);
    if (wert < 0) throw new Error("Kein gültiger Base32-Schlüssel");
    bits += wert.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totpCode(schluessel: string, zeitMs: number = Date.now()): string {
  const zaehler = Math.floor(zeitMs / 1000 / 30);
  const puffer = Buffer.alloc(8);
  puffer.writeBigUInt64BE(BigInt(zaehler));
  const hmac = createHmac("sha1", base32Dekodieren(schluessel)).update(puffer).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const zahl = (((hmac[offset] ?? 0) & 0x7f) << 24) | (((hmac[offset + 1] ?? 0) & 0xff) << 16) | (((hmac[offset + 2] ?? 0) & 0xff) << 8) | ((hmac[offset + 3] ?? 0) & 0xff);
  return String(zahl % 1_000_000).padStart(6, "0");
}
