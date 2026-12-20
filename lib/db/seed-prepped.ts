import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { kennzahlSpeicher } from "./schema-prepped";

/**
 * Beispieldaten für Zahlen, Heute und Server & Status (nur beim Entwickeln, `npm run seed`). Alles erfunden (entwurf/BRIEF.md).
 * Sie stehen mit `beispiel = true` im Zwischenspeicher: Die Seiten zeigen dazu klar „Beispieldaten“ und ersetzen sie sofort durch
 * echte Zahlen, sobald Prepped verbunden ist. Ohne Schlüssel gibt es sonst nur „Prepped nicht verbunden“.
 */
const tag = (n: number) => new Date(Date.UTC(2026, 11, 20 - n)).toISOString().slice(0, 10);
const verlauf = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ tag: tag(n - 1 - i), n: f(i) }));

const kennzahlen = (tage: number) => ({
  zeitraumTage: tage,
  konten: { gesamt: 2900, neu: Math.round(tage * 5.8), verlauf: verlauf(14, (i) => 4 + (i % 5)) },
  aktiv: { dau: 340, wau: 900, mau: 1500, verlauf: verlauf(14, (i) => 300 + i * 3) },
  northStar: { wert: 212, vorwoche: 190, verlauf: [{ woche: "2026-12-07", n: 190 }, { woche: "2026-12-14", n: 212 }] },
  retentionW4: 0.31,
  lernseiten: { summe: Math.round(tage * 60), verlauf: verlauf(14, () => 60) },
  uebungen: { summe: tage * 170 },
  uploadZuUebung: 0.64,
  kiKosten: { summe: Math.round(tage * 5.45 * 100) / 100, jeAktiv: 0.025 },
  fehlerrate: 0.012,
  offeneSchulAnfragen: 3,
});

const kiKosten = {
  waehrung: "EUR",
  woche: { summe: 38.2, vorwoche: 29.2 },
  heute: { erklaerung: 4.5, uebung: 1.2 },
  funktionen: [
    { schluessel: "erklaerung", name: "Erklärung", aufrufe: 1200, durchschnitt: 0.02, summe: 24, trend: 0.31, p50Ms: 900, p95Ms: 2400, fehlerrate: 0.01 },
    { schluessel: "uebung", name: "Übungen erzeugen", aufrufe: 800, durchschnitt: 0.0178, summe: 14.2, trend: 0.12, p50Ms: 1500, p95Ms: 4100, fehlerrate: 0.02 },
  ],
  tage: verlauf(7, (i) => 5 + i * 0.1).map((p) => ({ tag: p.tag, summe: p.n })),
  monate: [{ monat: "2026-10", summe: 96.4 }, { monat: "2026-11", summe: 120.5 }, { monat: "2026-12", summe: 80 }],
  fehlgeschlagen: { anzahl7Tage: 2, letzte: [{ zeit: "2026-12-19T10:00:00Z", funktion: "Übungen erzeugen", grund: "Zeitüberschreitung" }] },
};

export const BEISPIELE: Record<string, unknown> = { "kennzahlen:7": kennzahlen(7), "kennzahlen:30": kennzahlen(30), "kennzahlen:90": kennzahlen(90), "kennzahlen:365": kennzahlen(365), "ki-kosten": kiKosten };

export async function preppedSeed(db: PostgresJsDatabase<Record<string, unknown>>): Promise<{ angelegt: number }> {
  const stand = new Date("2026-12-20T10:00:00Z");
  const neu = await db
    .insert(kennzahlSpeicher)
    .values(Object.entries(BEISPIELE).map(([schluessel, wert]) => ({ schluessel, wertJson: JSON.stringify(wert), stand, beispiel: true })))
    .onConflictDoNothing({ target: kennzahlSpeicher.schluessel })
    .returning({ id: kennzahlSpeicher.id });
  return { angelegt: neu.length };
}
