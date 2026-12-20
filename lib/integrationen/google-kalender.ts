import { schluesselDa } from "@/lib/verschluesselung";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { tagVon, wienerZeit, ZONE } from "@/lib/kalender-regeln";

/**
 * Google Kalender (docs/ARCHITEKTUR.md, Integrationen): Termine lesen und anlegen, je Person per OAuth. Diese Datei kennt NUR
 * Google (HTTP, Adressen, Umwandlung der Formate); wer wann abgleicht und was in der Datenbank steht, regelt
 * lib/kalender/google-sync.ts. Das HTTP steckt in EINER austauschbaren Funktion (`googleHttpSetzen`), damit Tests nie echtes
 * Google ansprechen. Alles ist nur aktiv, wenn GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET gesetzt sind (sonst „Google nicht
 * eingerichtet“ auf der Seite).
 *
 * Stand: gegen echtes Google NICHT geprüft (es gab keine Zugangsdaten). Die Aufrufe folgen der Dokumentation der
 * Calendar API v3 und des OAuth-2.0-Ablaufs für Webserver; die Tests laufen gegen einen nachgebauten Google-Server (Mock).
 */

/** Der Merkzettel gegen gefälschte Anfragen (CSRF): Zufallswert im Cookie und in der Adresse, beim Rückruf müssen beide gleich sein */
export const STATE_COOKIE = "hq_google_state";
export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/calendar/v3";

// ---------- Austauschbares HTTP ----------

export type GoogleHttp = (url: string, init?: RequestInit) => Promise<Response>;
const echtesHttp: GoogleHttp = (url, init) => fetch(url, init);
let http: GoogleHttp = echtesHttp;

/** Nur für Tests: eigene Funktion statt echtem `fetch` (ohne Argument wieder das echte) */
export function googleHttpSetzen(f?: GoogleHttp): void {
  http = f ?? echtesHttp;
}

// ---------- Einrichtung ----------

export const googleEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) && schluesselDa(env.HQ_VERSCHLUESSELUNG_SCHLUESSEL);

/** Warum „Google nicht eingerichtet“ ist, für den Hinweis auf der Seite */
export function googleFehlt(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return "GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET fehlen in der .env am Server.";
  if (!schluesselDa(env.HQ_VERSCHLUESSELUNG_SCHLUESSEL)) return "HQ_VERSCHLUESSELUNG_SCHLUESSEL fehlt oder ist ungültig.";
  return null;
}

export const hqUrl = (env: NodeJS.ProcessEnv = process.env): string => (env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
export const redirectUri = (env: NodeJS.ProcessEnv = process.env): string => `${hqUrl(env)}/api/google/callback`;

export class GoogleFehler extends Error {
  constructor(message: string, readonly status: number, readonly neuVerbinden = false) {
    super(message);
    this.name = "GoogleFehler";
  }
}

// ---------- OAuth ----------

export function autorisierungsUrl(state: string, env: NodeJS.ProcessEnv = process.env): string {
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID ?? "", redirect_uri: redirectUri(env), response_type: "code", scope: GOOGLE_SCOPE,
    // offline + consent: nur so gibt Google einen Refresh-Token heraus (sonst müsste man sich jede Stunde neu anmelden)
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return `${AUTH_URL}?${p.toString()}`;
}

export type Token = { refresh: string; zugriff: string; laeuftAb: number };

async function tokenAnfrage(felder: Record<string, string>, env: NodeJS.ProcessEnv): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
  const antwort = await http(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID ?? "", client_secret: env.GOOGLE_CLIENT_SECRET ?? "", ...felder }).toString(),
  });
  const text = await antwort.text();
  let json: { access_token?: string; refresh_token?: string; expires_in?: number; error?: string } = {};
  try { json = JSON.parse(text); } catch { /* keine JSON-Antwort */ }
  if (!antwort.ok || !json.access_token) {
    // invalid_grant = der Zugang wurde bei Google widerrufen oder ist abgelaufen: nur neu verbinden hilft
    throw new GoogleFehler(`Google lehnt den Zugang ab (${json.error ?? antwort.status}).`, antwort.status, json.error === "invalid_grant" || antwort.status === 400 || antwort.status === 401);
  }
  return { access_token: json.access_token, refresh_token: json.refresh_token, expires_in: json.expires_in ?? 3600 };
}

/** Tauscht den Code aus dem Rückruf gegen Token (nur mit Refresh-Token brauchbar) */
export async function codeTauschen(code: string, jetzt = Date.now(), env: NodeJS.ProcessEnv = process.env): Promise<Token> {
  const t = await tokenAnfrage({ code, grant_type: "authorization_code", redirect_uri: redirectUri(env) }, env);
  if (!t.refresh_token) throw new GoogleFehler("Google hat keinen dauerhaften Zugang erlaubt. Bitte noch einmal verbinden und alle Häkchen setzen.", 400, true);
  return { refresh: t.refresh_token, zugriff: t.access_token, laeuftAb: jetzt + t.expires_in * 1000 };
}

/** Neuer Zugriffs-Token aus dem Refresh-Token (läuft nach etwa einer Stunde ab) */
export async function tokenErneuern(token: Token, jetzt = Date.now(), env: NodeJS.ProcessEnv = process.env): Promise<Token> {
  const t = await tokenAnfrage({ refresh_token: token.refresh, grant_type: "refresh_token" }, env);
  return { refresh: t.refresh_token ?? token.refresh, zugriff: t.access_token, laeuftAb: jetzt + t.expires_in * 1000 };
}

/** Zugang bei Google widerrufen (beim Trennen); ein Fehler hier ist nicht schlimm, der Zugang wird im HQ trotzdem gelöscht */
export async function tokenWiderrufen(token: Token): Promise<void> {
  try {
    await http(REVOKE_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: token.refresh }).toString() });
  } catch {
    // Google nicht erreichbar: egal
  }
}

// ---------- Kalender-API ----------

async function api<T>(zugriff: string, methode: string, pfad: string, query: Record<string, string> = {}, body?: unknown): Promise<T | null> {
  const q = new URLSearchParams(query).toString();
  const antwort = await http(`${API}${pfad}${q ? `?${q}` : ""}`, {
    method: methode,
    headers: { authorization: `Bearer ${zugriff}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (antwort.status === 204) return null;
  const text = await antwort.text();
  if (!antwort.ok) {
    let grund = "";
    try { grund = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* kein JSON */ }
    throw new GoogleFehler(`Google Kalender antwortet mit ${antwort.status}${grund ? `: ${grund}` : ""}`, antwort.status, antwort.status === 401);
  }
  return text ? (JSON.parse(text) as T) : null;
}

/** Die Adresse des Kalenders (zur Anzeige „verbunden mit …“) */
export async function kalenderMail(zugriff: string, kalenderId = "primary"): Promise<string> {
  const k = await api<{ id?: string }>(zugriff, "GET", `/calendars/${encodeURIComponent(kalenderId)}`);
  return k?.id ?? "";
}

export type GoogleEreignis = {
  id: string;
  status?: string;
  etag?: string;
  summary?: string;
  description?: string;
  location?: string;
  eventType?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
};

export type Lesestand = { ereignisse: GoogleEreignis[]; syncToken: string | null };

/**
 * Liest Ereignisse. Mit `syncToken` nur die Änderungen seit dem letzten Mal (gelöschte kommen als status „cancelled“); ohne
 * Token alles im Zeitfenster. Wiederholungen liefert Google einzeln (`singleEvents`), so muss das HQ keine Regeln auflösen.
 * Ist der Sync-Token abgelaufen (410), wirft die Funktion `GoogleFehler` mit status 410: dann komplett neu lesen.
 */
export async function ereignisseLesen(zugriff: string, kalenderId: string, opt: { syncToken?: string | null; von: Date; bis: Date }): Promise<Lesestand> {
  const ereignisse: GoogleEreignis[] = [];
  let seite: string | undefined;
  let syncToken: string | null = null;
  for (let n = 0; n < 50; n++) {
    const query: Record<string, string> = { singleEvents: "true", maxResults: "250", showDeleted: "true" };
    if (opt.syncToken) query.syncToken = opt.syncToken;
    else { query.timeMin = opt.von.toISOString(); query.timeMax = opt.bis.toISOString(); }
    if (seite) query.pageToken = seite;
    const r = await api<{ items?: GoogleEreignis[]; nextPageToken?: string; nextSyncToken?: string }>(zugriff, "GET", `/calendars/${encodeURIComponent(kalenderId)}/events`, query);
    ereignisse.push(...(r?.items ?? []));
    if (r?.nextPageToken) { seite = r.nextPageToken; continue; }
    syncToken = r?.nextSyncToken ?? null;
    break;
  }
  return { ereignisse, syncToken };
}

export async function ereignisAnlegen(zugriff: string, kalenderId: string, ereignis: object): Promise<{ id: string; etag: string | null }> {
  // sendUpdates=none: Google verschickt keine Einladungs-Mails (nach außen senden nur nach Bestätigung durch einen Menschen)
  const r = await api<GoogleEreignis>(zugriff, "POST", `/calendars/${encodeURIComponent(kalenderId)}/events`, { sendUpdates: "none" }, ereignis);
  if (!r?.id) throw new GoogleFehler("Google hat den Termin nicht angelegt.", 500);
  return { id: r.id, etag: r.etag ?? null };
}

export async function ereignisAendern(zugriff: string, kalenderId: string, id: string, ereignis: object): Promise<{ id: string; etag: string | null }> {
  const r = await api<GoogleEreignis>(zugriff, "PUT", `/calendars/${encodeURIComponent(kalenderId)}/events/${encodeURIComponent(id)}`, { sendUpdates: "none" }, ereignis);
  return { id, etag: r?.etag ?? null };
}

/** Löscht ein Ereignis; „gibt es schon nicht mehr“ (404, 410) ist in Ordnung */
export async function ereignisLoeschen(zugriff: string, kalenderId: string, id: string): Promise<void> {
  try {
    await api(zugriff, "DELETE", `/calendars/${encodeURIComponent(kalenderId)}/events/${encodeURIComponent(id)}`, { sendUpdates: "none" });
  } catch (fehler) {
    if (fehler instanceof GoogleFehler && (fehler.status === 404 || fehler.status === 410)) return;
    throw fehler;
  }
}

// ---------- Umwandlung HQ <-> Google ----------

export type TerminFuerGoogle = { id: string; titel: string; start: Date; ende: Date; ganztag: boolean; wiederholung: string; erinnerungMin: number; notiz: string };

/** Ein HQ-Termin als Google-Ereignis. Gäste werden bewusst nicht gesetzt (sonst würde Google Einladungen verschicken). */
export function terminZuGoogle(t: TerminFuerGoogle): GoogleEreignis & { recurrence?: string[]; reminders?: object } {
  const ereignis: GoogleEreignis & { recurrence?: string[]; reminders?: object } = {
    id: "",
    summary: t.titel,
    description: t.notiz || undefined,
    start: t.ganztag ? { date: tagVon(t.start) } : { dateTime: t.start.toISOString() },
    end: t.ganztag ? { date: tagVon(t.ende) } : { dateTime: t.ende.toISOString() },
    extendedProperties: { private: { hqTermin: t.id } },
  };
  if (!t.ganztag) {
    (ereignis.start as Record<string, string>).timeZone = ZONE;
    (ereignis.end as Record<string, string>).timeZone = ZONE;
  }
  if (t.wiederholung === "woche") ereignis.recurrence = ["RRULE:FREQ=WEEKLY"];
  if (t.wiederholung === "monat") ereignis.recurrence = ["RRULE:FREQ=MONTHLY"];
  if (t.erinnerungMin > 0) ereignis.reminders = { useDefault: false, overrides: [{ method: "popup", minutes: t.erinnerungMin }] };
  delete (ereignis as { id?: string }).id;
  return ereignis;
}

export type TerminAusGoogle = { googleId: string; etag: string | null; titel: string; start: Date; ende: Date; ganztag: boolean; notiz: string };

/** Ein Google-Ereignis als Termin-Spiegel, oder `null`, wenn es nicht übernommen wird (abgesagt, ohne Zeit, Arbeitsort …) */
export function googleZuTermin(e: GoogleEreignis): TerminAusGoogle | null {
  if (e.status === "cancelled" || e.eventType === "workingLocation") return null;
  const notiz = [e.description?.trim(), e.location ? `Ort: ${e.location}` : ""].filter(Boolean).join("\n");
  const titel = (e.summary ?? "").trim() || "(ohne Titel)";
  if (e.start?.date && e.end?.date) {
    return { googleId: e.id, etag: e.etag ?? null, titel, start: wienerZeit(e.start.date, "00:00"), ende: wienerZeit(e.end.date > e.start.date ? e.end.date : tageDazu(e.start.date, 1), "00:00"), ganztag: true, notiz };
  }
  if (e.start?.dateTime && e.end?.dateTime) {
    const start = new Date(e.start.dateTime), ende = new Date(e.end.dateTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(ende.getTime())) return null;
    return { googleId: e.id, etag: e.etag ?? null, titel, start, ende: ende > start ? ende : new Date(start.getTime() + 30 * 60_000), ganztag: false, notiz };
  }
  return null;
}

/** Hat das Ereignis seinen Ursprung im HQ? (Das HQ bestimmt dann; Änderungen in Google werden nicht übernommen.) */
export const stammtAusHq = (e: GoogleEreignis): string | null => e.extendedProperties?.private?.hqTermin ?? null;
