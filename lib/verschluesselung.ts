import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Zugangsdaten in der Datenbank werden verschlüsselt gespeichert (CLAUDE.md: „Zugangsdaten in der Datenbank verschlüsselt
 * speichern, Schlüssel aus einer Umgebungsvariable“). AES-256-GCM: Jede Verschlüsselung bekommt eine neue zufällige Zahl
 * (IV), und der Auth-Tag fällt auf, wenn jemand den Text in der Datenbank verändert oder der falsche Schlüssel benutzt wird.
 *
 * Schlüssel: Umgebungsvariable HQ_VERSCHLUESSELUNG_SCHLUESSEL, 32 zufällige Bytes als Base64 (`openssl rand -base64 32`).
 * Format des gespeicherten Textes: `v1:` + Base64(IV 12 Byte | Tag 16 Byte | verschlüsselte Daten).
 * Ohne gültigen Schlüssel wird NIE im Klartext gespeichert: es gibt einen Fehler.
 */

const VERSION = "v1:";
const IV_LAENGE = 12;
const TAG_LAENGE = 16;

export class VerschluesselungFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerschluesselungFehler";
  }
}

function schluesselAus(wert: string | undefined): Buffer {
  if (!wert) throw new VerschluesselungFehler("HQ_VERSCHLUESSELUNG_SCHLUESSEL fehlt (siehe .env.example).");
  const roh = Buffer.from(wert.trim(), "base64");
  if (roh.length !== 32) throw new VerschluesselungFehler("HQ_VERSCHLUESSELUNG_SCHLUESSEL muss 32 Bytes als Base64 sein (openssl rand -base64 32).");
  return roh;
}

/** Ist ein brauchbarer Schlüssel gesetzt? (für die Hinweise auf den Seiten, ohne Fehler zu werfen) */
export function schluesselDa(wert: string | undefined): boolean {
  try {
    schluesselAus(wert);
    return true;
  } catch {
    return false;
  }
}

export function verschluessele(klartext: string, schluessel: string | undefined = process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL): string {
  const key = schluesselAus(schluessel);
  const iv = randomBytes(IV_LAENGE);
  const chiffre = createCipheriv("aes-256-gcm", key, iv);
  const daten = Buffer.concat([chiffre.update(klartext, "utf8"), chiffre.final()]);
  return VERSION + Buffer.concat([iv, chiffre.getAuthTag(), daten]).toString("base64");
}

export function entschluessele(text: string, schluessel: string | undefined = process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL): string {
  const key = schluesselAus(schluessel);
  if (!text.startsWith(VERSION)) throw new VerschluesselungFehler("Der gespeicherte Wert ist nicht verschlüsselt oder hat ein unbekanntes Format.");
  const roh = Buffer.from(text.slice(VERSION.length), "base64");
  if (roh.length < IV_LAENGE + TAG_LAENGE) throw new VerschluesselungFehler("Der gespeicherte Wert ist beschädigt.");
  try {
    const dechiffre = createDecipheriv("aes-256-gcm", key, roh.subarray(0, IV_LAENGE));
    dechiffre.setAuthTag(roh.subarray(IV_LAENGE, IV_LAENGE + TAG_LAENGE));
    return Buffer.concat([dechiffre.update(roh.subarray(IV_LAENGE + TAG_LAENGE)), dechiffre.final()]).toString("utf8");
  } catch {
    throw new VerschluesselungFehler("Entschlüsseln nicht möglich (falscher Schlüssel oder veränderter Wert).");
  }
}
