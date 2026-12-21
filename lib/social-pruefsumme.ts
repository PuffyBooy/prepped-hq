import { createHash } from "node:crypto";

/**
 * Fingerabdruck einer Freigabe (nur am Server benutzt, darum getrennt von lib/social-regeln.ts, das auch im Browser läuft).
 */

/** Felder, deren Änderung eine Freigabe ungültig macht */
export type FreigabeInhalt = { titel: string; text: string; hashtags: string; geplantFuer: Date | null; kanaele: string[] };

/** Fingerabdruck dessen, was freigegeben wird. Kanäle in fester Reihenfolge, damit die Reihenfolge der Auswahl egal ist. */
export function freigabePruefsumme(i: FreigabeInhalt): string {
  const roh = JSON.stringify([i.titel.trim(), i.text.trim(), i.hashtags.trim(), i.geplantFuer ? i.geplantFuer.toISOString() : null, [...i.kanaele].sort()]);
  return createHash("sha256").update(roh).digest("hex");
}
