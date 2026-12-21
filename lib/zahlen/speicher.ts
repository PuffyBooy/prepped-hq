import "server-only";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/lib/db";
import { kennzahlSpeicher } from "@/lib/db/schema";
import { aktivePraefix } from "@/lib/integrationen/installationen";
import type { PreppedAntwort } from "@/lib/integrationen/prepped";

/**
 * Zwischenspeicher für Summen aus Prepped, Sentry und PostHog (Tabelle `kennzahl_speicher`, docs/ARCHITEKTUR.md: „Kennzahlen dürfen
 * als Summen zwischengespeichert werden“). Nie Personendaten: gespeichert wird nur, was das Schema des Vertrags durchlässt.
 *
 * Verhalten (`mitSpeicher`):
 * - frischer Eintrag (jünger als `maxAlterMs`) → ohne Aufruf, außer die Person drückt „Aktualisieren“ (`erzwingen`)
 * - sonst Aufruf; klappt er, wird gespeichert
 * - Schlüssel fehlt → „nicht verbunden“. Einzige Ausnahme: Beispieldaten aus dem Seed (`beispiel`), die immer so gekennzeichnet bleiben
 * - Aufruf scheitert → der letzte gespeicherte Stand („veraltet“, mit seiner Zeit), sonst der Fehler
 */

export const KENNZAHLEN_FRISCH_MS = 5 * 60_000;

/** Sentry und PostHog gehören nicht zu einer Prepped-Installation und teilen sich EINEN Stand */
const GLOBAL = /^(sentry|posthog)(:|$)/;

/**
 * Schlüssel im Zwischenspeicher je Installation (Etappe 15): „prepped“ bleibt unverändert, jede andere Installation bekommt ihr
 * Präfix (Sacré Coeur: `sc:`), damit sich die Stände nie mischen. Gilt für `speicherLesen`, `speicherSchreiben` und `mitSpeicher`
 * automatisch; wer die Tabelle direkt anfasst, nimmt diese Funktion.
 */
export const speicherSchluessel = (schluessel: string): string => (GLOBAL.test(schluessel) ? schluessel : `${aktivePraefix()}${schluessel}`);

export type Quelle<T> =
  | { zustand: "ok"; daten: T; stand: string; beispiel: boolean; aus: "live" | "speicher" }
  | { zustand: "veraltet"; daten: T; stand: string; grund: string }
  | { zustand: "nicht_verbunden"; grund: string }
  | { zustand: "fehler"; grund: string };

export async function speicherLesen<S extends z.ZodType>(basisSchluessel: string, schema: S): Promise<{ daten: z.infer<S>; stand: Date; geholtAm: Date; beispiel: boolean } | null> {
  const schluessel = speicherSchluessel(basisSchluessel);
  const [r] = await db().select().from(kennzahlSpeicher).where(eq(kennzahlSpeicher.schluessel, schluessel));
  if (!r) return null;
  let roh: unknown;
  try { roh = JSON.parse(r.wertJson); } catch { return null; }
  const p = schema.safeParse(roh);
  return p.success ? { daten: p.data, stand: r.stand, geholtAm: r.geholtAm, beispiel: r.beispiel } : null;
}

export async function speicherSchreiben(basisSchluessel: string, daten: unknown, stand: string | Date, beispiel = false): Promise<void> {
  const schluessel = speicherSchluessel(basisSchluessel);
  const werte = { wertJson: JSON.stringify(daten), stand: new Date(stand), geholtAm: new Date(), beispiel };
  await db().insert(kennzahlSpeicher).values({ schluessel, ...werte }).onConflictDoUpdate({ target: kennzahlSpeicher.schluessel, set: werte });
}

export async function mitSpeicher<S extends z.ZodType>(
  schluessel: string,
  schema: S,
  holen: () => Promise<PreppedAntwort<z.infer<S>>>,
  opt: { maxAlterMs?: number; erzwingen?: boolean; jetzt?: Date } = {},
): Promise<Quelle<z.infer<S>>> {
  const jetzt = (opt.jetzt ?? new Date()).getTime();
  const alt = await speicherLesen(schluessel, schema);
  if (alt && !alt.beispiel && !opt.erzwingen && jetzt - alt.geholtAm.getTime() < (opt.maxAlterMs ?? KENNZAHLEN_FRISCH_MS)) {
    return { zustand: "ok", daten: alt.daten, stand: alt.stand.toISOString(), beispiel: false, aus: "speicher" };
  }
  const a = await holen();
  if (a.zustand === "ok") {
    await speicherSchreiben(schluessel, a.daten, a.stand);
    return { zustand: "ok", daten: a.daten, stand: a.stand, beispiel: false, aus: "live" };
  }
  if (alt?.beispiel && a.zustand === "nicht_verbunden") return { zustand: "ok", daten: alt.daten, stand: alt.stand.toISOString(), beispiel: true, aus: "speicher" };
  if (a.zustand === "nicht_verbunden") return a;
  if (alt && !alt.beispiel) return { zustand: "veraltet", daten: alt.daten, stand: alt.stand.toISOString(), grund: a.grund };
  return { zustand: "fehler", grund: a.grund };
}
