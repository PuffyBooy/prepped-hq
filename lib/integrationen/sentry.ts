import { z } from "zod";
import type { PreppedAntwort } from "@/lib/integrationen/prepped";

/**
 * Sentry (docs/ARCHITEKTUR.md, Integrationen): die fünf häufigsten offenen Fehler, nur lesen. Das HTTP steckt in EINER
 * austauschbaren Funktion (`sentryHttpSetzen`), Tests sprechen nie das echte Sentry an. Ohne SENTRY_AUTH_TOKEN und SENTRY_ORG gilt
 * „nicht verbunden“. Nichts hier wirft.
 *
 * STAND: gegen echtes Sentry NICHT geprüft. Aufruf laut Sentry-Doku „List an Organization's Issues“:
 * GET /api/0/organizations/{org}/issues/?query=is:unresolved&sort=freq&statsPeriod=7d&limit=5 mit `Authorization: Bearer <Token>`.
 * Der Token braucht nur das Recht `event:read` / `org:read`. Eine Fehlermeldung kann Text aus dem Code enthalten, aber keine
 * Nutzerdaten; wir lesen nur Titel, Ort, Zähler und Link.
 */

export type SentryHttp = (url: string, init?: RequestInit) => Promise<Response>;
let http: SentryHttp = (url, init) => fetch(url, init);
export function sentryHttpSetzen(f?: SentryHttp): void {
  http = f ?? ((url, init) => fetch(url, init));
}

export const sentryEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.SENTRY_AUTH_TOKEN?.trim() && env.SENTRY_ORG?.trim());
export const SENTRY_FEHLT = "SENTRY_AUTH_TOKEN und SENTRY_ORG fehlen in der .env am Server.";

export type SentryProblem = { id: string; titel: string; ort: string; anzahl: number; zuletzt: string | null; projekt: string; link: string | null };

const issueSchema = z.array(
  z.object({
    id: z.union([z.string(), z.number()]).transform(String),
    title: z.string(),
    culprit: z.string().nullish(),
    count: z.union([z.string(), z.number()]).transform((v) => Number(v) || 0),
    lastSeen: z.string().nullish(),
    project: z.object({ slug: z.string().optional(), name: z.string().optional() }).nullish(),
    permalink: z.string().nullish(),
  }),
);

export const sicherHttps = (u: string | null | undefined): string | null => (u && /^https:\/\/[^\s]+$/.test(u) ? u : null);

export async function sentryTop5(env: NodeJS.ProcessEnv = process.env, zeitlimitMs = 8_000): Promise<PreppedAntwort<SentryProblem[]>> {
  if (!sentryEingerichtet(env)) return { zustand: "nicht_verbunden", grund: SENTRY_FEHLT };
  const basis = (env.SENTRY_URL?.trim() || "https://sentry.io").replace(/\/$/, "");
  const url = `${basis}/api/0/organizations/${encodeURIComponent(env.SENTRY_ORG!.trim())}/issues/?${new URLSearchParams({ query: "is:unresolved", sort: "freq", statsPeriod: "7d", limit: "5" })}`;
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), zeitlimitMs);
  try {
    const antwort = await http(url, { headers: { authorization: `Bearer ${env.SENTRY_AUTH_TOKEN!.trim()}`, accept: "application/json" }, signal: abbruch.signal, cache: "no-store" });
    if (!antwort.ok) return { zustand: "fehler", status: antwort.status, grund: antwort.status === 401 || antwort.status === 403 ? "Sentry lehnt den Zugang ab (Token prüfen)." : `Sentry antwortet mit Status ${antwort.status}.` };
    const p = issueSchema.safeParse(await antwort.json().catch(() => null));
    if (!p.success) return { zustand: "fehler", grund: "Die Antwort von Sentry konnte nicht gelesen werden." };
    return {
      zustand: "ok", stand: new Date().toISOString(),
      daten: p.data.slice(0, 5).map((i) => ({ id: i.id, titel: i.title.slice(0, 200), ort: (i.culprit ?? "").slice(0, 200), anzahl: i.count, zuletzt: i.lastSeen ?? null, projekt: i.project?.slug ?? i.project?.name ?? "", link: sicherHttps(i.permalink) })),
    };
  } catch {
    return { zustand: "fehler", grund: abbruch.signal.aborted ? "Sentry antwortet nicht (Zeitlimit)." : "Sentry ist nicht erreichbar." };
  } finally {
    clearTimeout(timer);
  }
}
