/**
 * Einfache Bremse für die offenen OAuth-Endpunkte (Registrierung, Token): je IP höchstens `max` Aufrufe pro Minute, im Speicher
 * dieses Prozesses (genug gegen Durchprobieren; PKCE und die Einmal-Codes sind der eigentliche Schutz).
 */
const zaehler = new Map<string, { bis: number; n: number }>();

export function bremseGreift(schluessel: string, max: number, jetzt: number = Date.now()): boolean {
  if (zaehler.size > 5000) for (const [k, v] of zaehler) if (v.bis < jetzt) zaehler.delete(k);
  const e = zaehler.get(schluessel);
  if (!e || e.bis < jetzt) {
    zaehler.set(schluessel, { bis: jetzt + 60_000, n: 1 });
    return false;
  }
  e.n += 1;
  return e.n > max;
}

/** Die IP aus den Köpfen des gemeinsamen Eingangs (Caddy setzt sie bei jeder Anfrage neu) */
export const ipVon = (kopf: Headers): string => (kopf.get("x-real-ip") ?? kopf.get("x-forwarded-for")?.split(",")[0] ?? "unbekannt").trim();
