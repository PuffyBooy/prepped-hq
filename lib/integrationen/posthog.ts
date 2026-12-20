import { z } from "zod";
import type { PreppedAntwort } from "@/lib/integrationen/prepped";

/**
 * PostHog (EU, docs/ARCHITEKTUR.md): Onboarding-Trichter und Kohorten, NUR Summen. Das HQ stellt nie eine Abfrage nach
 * Personen: jede Abfrage unten zählt nur (`count`) und gruppiert nach Ereignis bzw. Woche, und jede schließt Konten der
 * Altersgruppe „u14“ aus (CLAUDE.md: Nutzungsdaten nie unter 14; PostHog läuft in Prepped ohnehin nur mit Zustimmung).
 * Das HTTP steckt in EINER austauschbaren Funktion (`posthogHttpSetzen`). Ohne POSTHOG_PROJEKT_ID und POSTHOG_API_KEY: „nicht verbunden“.
 *
 * STAND: gegen echtes PostHog NICHT geprüft. Annahmen: Aufruf POST /api/projects/{id}/query/ mit `{ query: { kind: "HogQLQuery", query } }`
 * und Personal API Key (nur lesen); Ereignisnamen unten (`FUNNEL_SCHRITTE`) und die Eigenschaft `altersgruppe` müssen mit dem
 * übereinstimmen, was Prepped an PostHog sendet. Das ist in docs/PREPPED-SCHNITTSTELLE.md als offener Punkt vermerkt.
 */

export type PosthogHttp = (url: string, init?: RequestInit) => Promise<Response>;
let http: PosthogHttp = (url, init) => fetch(url, init);
export function posthogHttpSetzen(f?: PosthogHttp): void {
  http = f ?? ((url, init) => fetch(url, init));
}

export const posthogEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.POSTHOG_PROJEKT_ID?.trim() && env.POSTHOG_API_KEY?.trim());
export const POSTHOG_FEHLT = "POSTHOG_PROJEKT_ID und POSTHOG_API_KEY fehlen in der .env am Server.";

/** Ereignisname in PostHog → Beschriftung (Annahme, siehe oben) */
export const FUNNEL_SCHRITTE: readonly (readonly [string, string])[] = [
  ["registriert", "Registriert"],
  ["onboarding_abgeschlossen", "Onboarding abgeschlossen"],
  ["stoff_hochgeladen", "Stoff hochgeladen"],
  ["uebung_beantwortet", "Erste Übung beantwortet"],
];

const OHNE_U14 = "coalesce(toString(properties.altersgruppe), '') != 'u14'";

export const FUNNEL_SQL = (tage: number): string =>
  `select event, count(distinct person_id) from events where event in (${FUNNEL_SCHRITTE.map(([e]) => `'${e}'`).join(", ")}) and timestamp >= now() - interval ${Math.trunc(tage)} day and ${OHNE_U14} group by event`;

export const KOHORTEN_SQL = `select toStartOfWeek(r.erst) as kohorte, count(distinct r.person_id) as n, countDistinctIf(r.person_id, e.timestamp >= r.erst + toIntervalDay(7) and e.timestamp < r.erst + toIntervalDay(14)) as w1, countDistinctIf(r.person_id, e.timestamp >= r.erst + toIntervalDay(28) and e.timestamp < r.erst + toIntervalDay(35)) as w4 from (select person_id, min(timestamp) as erst from events where event = 'registriert' and timestamp >= now() - interval 120 day and ${OHNE_U14} group by person_id) r left join events e on e.person_id = r.person_id and e.timestamp >= r.erst group by kohorte order by kohorte desc limit 12`;

export type TrichterSchritt = { ereignis: string; name: string; personen: number };
export type Kohorte = { woche: string; n: number; w1: number; w4: number };
export type PosthogDaten = { trichter: TrichterSchritt[]; kohorten: Kohorte[] };

const ergebnisse = z.object({ results: z.array(z.array(z.unknown())) });

async function abfrage(sql: string, env: NodeJS.ProcessEnv, abbruch: AbortSignal): Promise<{ ok: true; zeilen: unknown[][] } | { ok: false; grund: string; status?: number }> {
  const basis = (env.POSTHOG_URL?.trim() || "https://eu.posthog.com").replace(/\/$/, "");
  const antwort = await http(`${basis}/api/projects/${encodeURIComponent(env.POSTHOG_PROJEKT_ID!.trim())}/query/`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.POSTHOG_API_KEY!.trim()}`, "content-type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query: sql } }),
    signal: abbruch, cache: "no-store",
  });
  if (!antwort.ok) return { ok: false, status: antwort.status, grund: antwort.status === 401 || antwort.status === 403 ? "PostHog lehnt den Zugang ab (Schlüssel prüfen)." : `PostHog antwortet mit Status ${antwort.status}.` };
  const p = ergebnisse.safeParse(await antwort.json().catch(() => null));
  return p.success ? { ok: true, zeilen: p.data.results } : { ok: false, grund: "Die Antwort von PostHog konnte nicht gelesen werden." };
}

export async function posthogLesen(tage = 30, env: NodeJS.ProcessEnv = process.env, zeitlimitMs = 10_000): Promise<PreppedAntwort<PosthogDaten>> {
  if (!posthogEingerichtet(env)) return { zustand: "nicht_verbunden", grund: POSTHOG_FEHLT };
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), zeitlimitMs);
  try {
    const [t, k] = await Promise.all([abfrage(FUNNEL_SQL(tage), env, abbruch.signal), abfrage(KOHORTEN_SQL, env, abbruch.signal)]);
    if (!t.ok) return { zustand: "fehler", grund: t.grund, status: t.status };
    if (!k.ok) return { zustand: "fehler", grund: k.grund, status: k.status };
    const nachEreignis = new Map(t.zeilen.map((z) => [String(z[0]), Number(z[1]) || 0]));
    return {
      zustand: "ok", stand: new Date().toISOString(),
      daten: {
        trichter: FUNNEL_SCHRITTE.map(([ereignis, name]) => ({ ereignis, name, personen: nachEreignis.get(ereignis) ?? 0 })),
        kohorten: k.zeilen.map((z) => ({ woche: String(z[0]).slice(0, 10), n: Number(z[1]) || 0, w1: Number(z[2]) || 0, w4: Number(z[3]) || 0 })),
      },
    };
  } catch {
    return { zustand: "fehler", grund: abbruch.signal.aborted ? "PostHog antwortet nicht (Zeitlimit)." : "PostHog ist nicht erreichbar." };
  } finally {
    clearTimeout(timer);
  }
}
