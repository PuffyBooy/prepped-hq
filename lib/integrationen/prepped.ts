import { randomUUID } from "node:crypto";
import { z } from "zod";
import { aktiveInstallation, installationFinden, installationSchluessel } from "@/lib/integrationen/installationen";
import {
  aktionAntwortV2Schema, meldungenSchema, meldungEntscheidenEingabeSchema, PFADE_V2, schulAnfragenSchema, schulZugaengeSchema, schulZugangVerlaengernEingabeSchema, umfrageEingabeSchema,
  umfragenSchema, umfrageStatusEingabeSchema, wuenscheSchema, wunschLiveEingabeSchema,
  type AktionAntwortV2, type AktionV2Name, type Meldungen, type PreppedUmfragen, type PreppedWuensche, type SchulAnfragen, type SchulZugaenge,
  aktionAntwortSchema, datenschutzSchema, fehlerHuelle, kennzahlenSchema, kiKostenSchema, kontenSchema, kontoDetailSchema, KOPF, nutzungBereinigen,
  PFADE, serverSchema, VERTRAG_VERSION, type AktionAntwort, type AktionEingabe, type AktionsName, type Datenschutz, type Kennzahlen, type KiKosten, type KontoDetail, type Konten,
  type ServerStatus, type Zeitraum,
} from "@/lib/prepped-vertrag";

/**
 * Client für die Schnittstelle von Prepped (docs/PREPPED-SCHNITTSTELLE.md, Form: lib/prepped-vertrag.ts). Diese Datei kennt NUR
 * diesen Vertrag. Das HTTP steckt in EINER austauschbaren Funktion (`preppedHttpSetzen`), damit Tests nie ein echtes Prepped
 * ansprechen. Nichts hier wirft: Jeder Aufruf liefert ein Ergebnis mit Zustand
 *   ok             = Antwort kam und passt zum Vertrag
 *   nicht_verbunden = kein Schlüssel in der .env (die Seiten zeigen ruhig „Prepped nicht verbunden“)
 *   fehler         = Prepped nicht erreichbar, Zeitlimit, Schlüssel abgelehnt oder Antwort passt nicht zum Vertrag
 * Der Schlüssel steht nie in einem Fehlertext oder Protokoll.
 *
 * STAND: gegen ein echtes Prepped NICHT geprüft (die Prepped-Seite ist noch nicht gebaut). Getestet gegen einen Mock, der den
 * Vertrag nachbaut.
 */

export type PreppedHttp = (url: string, init?: RequestInit) => Promise<Response>;
const echtesHttp: PreppedHttp = (url, init) => fetch(url, init);
let http: PreppedHttp = echtesHttp;

/** Nur für Tests: eigene Funktion statt echtem `fetch` (ohne Argument wieder das echte) */
export function preppedHttpSetzen(f?: PreppedHttp): void {
  http = f ?? echtesHttp;
}

/** Zeitlimit je Aufruf. Eine Seite darf nie an Prepped hängen bleiben. */
export const ZEITLIMIT_MS = 8_000;

/** Beide beziehen sich auf die AKTIVE Installation (Kontext `installationKontext`, Standard „prepped“, siehe installationen.ts) */
export const preppedEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(installationSchluessel(aktiveInstallation(), env));
export const preppedFehlt = (env: NodeJS.ProcessEnv = process.env): string | null => {
  if (preppedEingerichtet(env)) return null;
  const i = installationFinden(aktiveInstallation(), env);
  if (!i) return "Diese Installation gibt es im HQ nicht.";
  return i.kennung === "prepped"
    ? "PREPPED_HQ_SCHLUESSEL fehlt in der .env am Server (Schlüssel unter Prepped-Admin → Sicherheit ausstellen)."
    : `Für ${i.name} fehlt der HQ-Schlüssel in der .env am Server (Schlüssel im Admin der Installation unter Sicherheit ausstellen).`;
};

export type PreppedAntwort<T> =
  | { zustand: "ok"; daten: T; stand: string }
  | { zustand: "nicht_verbunden"; grund: string }
  | { zustand: "fehler"; grund: string; status?: number };

export type Handelnder = { id: string; rolle?: string | null };

const basis = (env: NodeJS.ProcessEnv) => installationFinden(aktiveInstallation(), env)?.url ?? "";

type Optionen = { query?: Record<string, string | number | undefined>; body?: unknown; akteur?: Handelnder; env?: NodeJS.ProcessEnv; zeitlimitMs?: number };

/** Ein Aufruf mit Zeitlimit, Prüfung gegen das Schema und Fehlerzustand statt Absturz */
export async function preppedAufruf<S extends z.ZodType>(methode: "GET" | "POST", pfad: string, daten: S, opt: Optionen = {}): Promise<PreppedAntwort<z.infer<S>>> {
  const env = opt.env ?? process.env;
  const fehlt = preppedFehlt(env);
  if (fehlt) return { zustand: "nicht_verbunden", grund: fehlt };

  let url = `${basis(env)}${pfad}`;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(opt.query ?? {})) if (v !== undefined && v !== "") q.set(k, String(v));
  if (q.size > 0) url += `?${q.toString()}`;

  const kopf: Record<string, string> = {
    [KOPF.autorisierung]: `Bearer ${installationSchluessel(aktiveInstallation(), env)}`,
    [KOPF.anfrage]: randomUUID(),
    [KOPF.vertrag]: String(VERTRAG_VERSION),
    accept: "application/json",
  };
  if (opt.akteur) {
    kopf[KOPF.akteur] = opt.akteur.id;
    if (opt.akteur.rolle) kopf[KOPF.akteurRolle] = encodeURIComponent(opt.akteur.rolle);
  }
  if (opt.body !== undefined) kopf["content-type"] = "application/json";

  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), opt.zeitlimitMs ?? ZEITLIMIT_MS);
  try {
    const antwort = await http(url, { method: methode, headers: kopf, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), signal: abbruch.signal, cache: "no-store" });
    const text = await antwort.text();
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* keine JSON-Antwort */ }

    if (!antwort.ok) {
      if (antwort.status === 401 || antwort.status === 403) return { zustand: "fehler", status: antwort.status, grund: "Prepped lehnt den Schlüssel ab (abgelaufen, gesperrt oder falsch)." };
      const f = fehlerHuelle.safeParse(json);
      return { zustand: "fehler", status: antwort.status, grund: f.success ? (f.data.fehler.text ?? f.data.fehler.code) : `Prepped antwortet mit Status ${antwort.status}.` };
    }
    const huelle = z.object({ stand: z.string().refine((v) => !Number.isNaN(Date.parse(v))), daten }).safeParse(json) as { success: true; data: { stand: string; daten: z.infer<S> } } | { success: false };
    if (!huelle.success) return { zustand: "fehler", status: antwort.status, grund: "Die Antwort von Prepped passt nicht zum vereinbarten Format." };
    return { zustand: "ok", daten: huelle.data.daten, stand: huelle.data.stand };
  } catch (fehler) {
    if (abbruch.signal.aborted) return { zustand: "fehler", grund: `Prepped antwortet nicht (Zeitlimit ${Math.round((opt.zeitlimitMs ?? ZEITLIMIT_MS) / 1000)} Sekunden).` };
    // Nur die Art des Fehlers, nie die Adresse mit Parametern
    return { zustand: "fehler", grund: `Prepped ist nicht erreichbar (${fehler instanceof Error ? fehler.name : "Fehler"}).` };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Lesen ----------

export const kennzahlenLesen = (tage: Zeitraum, akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<Kennzahlen>> =>
  preppedAufruf("GET", PFADE.kennzahlen, kennzahlenSchema, { query: { tage }, akteur, zeitlimitMs });

export const kiKostenLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<KiKosten>> => preppedAufruf("GET", PFADE.kiKosten, kiKostenSchema, { akteur, zeitlimitMs });

export const serverLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<ServerStatus>> => preppedAufruf("GET", PFADE.server, serverSchema, { akteur, zeitlimitMs });

export type KontenFilter = { suche?: string; rolle?: string; alter?: string; status?: string; schulform?: string; sortierung?: string; seite?: number };
export const kontenLesen = (f: KontenFilter, akteur?: Handelnder): Promise<PreppedAntwort<Konten>> =>
  preppedAufruf("GET", PFADE.konten, kontenSchema, { query: { ...f }, akteur });

export async function kontoLesen(id: string, akteur?: Handelnder): Promise<PreppedAntwort<KontoDetail>> {
  const a = await preppedAufruf("GET", PFADE.konto(id), kontoDetailSchema, { akteur });
  // Auch wenn Prepped versehentlich Nutzungsdaten eines Kontos unter 14 mitschickt: im HQ kommen sie nie an
  return a.zustand === "ok" ? { ...a, daten: nutzungBereinigen(a.daten) } : a;
}

export const datenschutzLesen = (akteur?: Handelnder): Promise<PreppedAntwort<Datenschutz>> => preppedAufruf("GET", PFADE.datenschutz, datenschutzSchema, { akteur });

// ---------- Aktionen (jede einzeln, immer mit Akteur; die Rechte prüft lib/nutzer/aktionen.ts VOR dem Aufruf) ----------

export const preppedAktion = (name: AktionsName, eingabe: AktionEingabe, akteur: Handelnder): Promise<PreppedAntwort<AktionAntwort>> =>
  preppedAufruf("POST", PFADE.aktion(name), aktionAntwortSchema, { body: eingabe, akteur });

// ---------- Version 2 (Etappe 8): Meldungen, Schulen, Wünsche, Umfragen ----------

export const meldungenLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<Meldungen>> => preppedAufruf("GET", PFADE_V2.meldungen, meldungenSchema, { akteur, zeitlimitMs });
export const schulAnfragenLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<SchulAnfragen>> => preppedAufruf("GET", PFADE_V2.schulAnfragen, schulAnfragenSchema, { akteur, zeitlimitMs });
export const schulZugaengeLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<SchulZugaenge>> => preppedAufruf("GET", PFADE_V2.schulZugaenge, schulZugaengeSchema, { akteur, zeitlimitMs });
export const wuenscheLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<PreppedWuensche>> => preppedAufruf("GET", PFADE_V2.wuensche, wuenscheSchema, { akteur, zeitlimitMs });
export const umfragenLesen = (akteur?: Handelnder, zeitlimitMs?: number): Promise<PreppedAntwort<PreppedUmfragen>> => preppedAufruf("GET", PFADE_V2.umfragen, umfragenSchema, { akteur, zeitlimitMs });

const EINGABE_SCHEMA: Record<AktionV2Name, z.ZodType> = {
  "meldung-entscheiden": meldungEntscheidenEingabeSchema,
  "schul-zugang-verlaengern": schulZugangVerlaengernEingabeSchema,
  "wunsch-live": wunschLiveEingabeSchema,
  "umfrage-anlegen": umfrageEingabeSchema,
  "umfrage-status": umfrageStatusEingabeSchema,
};

/**
 * Aktion der Version 2. Die Eingabe wird HIER gegen den Vertrag geprüft, bevor irgendetwas rausgeht: Eine Umfrage für unter 14, ohne
 * Zustimmung oder mit mehr als 3 Fragen verlässt das HQ nie (zweite Sperre neben den Formularen und lib/umfragen/*). Eine Eingabe,
 * die nicht passt, ergibt `fehler` ohne Netzaufruf.
 */
export function preppedAktionV2(name: AktionV2Name, eingabe: unknown, akteur: Handelnder): Promise<PreppedAntwort<AktionAntwortV2>> {
  const p = EINGABE_SCHEMA[name].safeParse(eingabe);
  if (!p.success) return Promise.resolve({ zustand: "fehler", grund: `Die Eingabe passt nicht zum Vertrag mit Prepped und wurde nicht gesendet: ${p.error.issues[0]?.message ?? "ungültig"}` });
  return preppedAufruf("POST", PFADE_V2.aktion(name), aktionAntwortV2Schema, { body: p.data, akteur });
}
