import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Kurzlebiger, öffentlicher Link auf EINE Datei eines Social-Posts, damit Buffer sie beim Übergeben holen kann (Dateien im HQ sind sonst privat).
 * Ohne Datenbank-Eintrag: `<dateiId>.<läuft ab (Sekunden)>.<Signatur>`, signiert mit dem Server-Geheimnis (BETTER_AUTH_SECRET).
 * Buffer holt die Datei sofort beim Übergeben (nicht erst zum Posttermin), darum reichen 30 Minuten.
 * Die Route prüft zusätzlich, dass der Post noch „freigegeben“ ist (app/api/social-medien/[token]/route.ts).
 */
export const MEDIEN_LINK_MINUTEN = 30;
export const MEDIEN_TOKEN = /^[0-9a-f-]{36}\.\d{9,12}\.[A-Za-z0-9_-]{43}$/;

const signatur = (nutzlast: string, geheimnis: string) => createHmac("sha256", geheimnis).update(`social-medien:${nutzlast}`).digest("base64url");

export function medienTokenMachen(dateiId: string, jetzt: Date, geheimnis: string): { token: string; bis: Date } {
  if (!geheimnis) throw new Error("Kein Server-Geheimnis gesetzt.");
  const bis = new Date(jetzt.getTime() + MEDIEN_LINK_MINUTEN * 60_000);
  const nutzlast = `${dateiId}.${Math.floor(bis.getTime() / 1000)}`;
  return { token: `${nutzlast}.${signatur(nutzlast, geheimnis)}`, bis };
}

/** Gibt die Datei-ID zurück, wenn Signatur und Frist stimmen, sonst null */
export function medienTokenPruefen(token: string, jetzt: Date, geheimnis: string): string | null {
  if (!geheimnis || !MEDIEN_TOKEN.test(token)) return null;
  const [dateiId, bis, sig] = token.split(".") as [string, string, string];
  const soll = Buffer.from(signatur(`${dateiId}.${bis}`, geheimnis)), ist = Buffer.from(sig);
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return null;
  return Number(bis) * 1000 > jetzt.getTime() ? dateiId : null;
}

export const medienLinkUrl = (basis: string, token: string) => `${basis.replace(/\/$/, "")}/api/social-medien/${token}`;

/**
 * Hochlade-Link einer KI für BILDER (und kleine Videos) an EINEN Post: `<postId>.<kontoId>.<läuft ab>.<Signatur>`, ohne Datenbank.
 * Gilt 30 Minuten und darf mehrfach benutzt werden (ein Karussell hat mehrere Bilder). Die Route prüft bei jedem Hochladen die Rechte der Person neu,
 * den Zustand des Posts (nur Entwurf bzw. Freigabe-Warteschlange) und das Limit von 20 Dateien je Post.
 */
export const UPLOAD_TOKEN = /^[0-9a-f-]{36}\.[0-9a-f-]{36}\.\d{9,12}\.[A-Za-z0-9_-]{43}$/;

export function uploadTokenMachen(postId: string, kontoId: string, jetzt: Date, geheimnis: string): { token: string; bis: Date } {
  if (!geheimnis) throw new Error("Kein Server-Geheimnis gesetzt.");
  const bis = new Date(jetzt.getTime() + MEDIEN_LINK_MINUTEN * 60_000);
  const nutzlast = `${postId}.${kontoId}.${Math.floor(bis.getTime() / 1000)}`;
  return { token: `${nutzlast}.${signatur(`upload:${nutzlast}`, geheimnis)}`, bis };
}

export function uploadTokenPruefen(token: string, jetzt: Date, geheimnis: string): { postId: string; kontoId: string } | null {
  if (!geheimnis || !UPLOAD_TOKEN.test(token)) return null;
  const [postId, kontoId, bis, sig] = token.split(".") as [string, string, string, string];
  const soll = Buffer.from(signatur(`upload:${postId}.${kontoId}.${bis}`, geheimnis)), ist = Buffer.from(sig);
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return null;
  return Number(bis) * 1000 > jetzt.getTime() ? { postId, kontoId } : null;
}

export const uploadLinkUrl = (basis: string, token: string) => `${basis.replace(/\/$/, "")}/api/social-upload/${token}`;
