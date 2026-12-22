/**
 * Fehler-Meldung des HQ an Sentry (eigenes Projekt „prepped-hq“), ohne SDK: ein kleiner Sender, der Fehler als
 * Sentry-„Envelope“ per fetch schickt. Warum ohne SDK: das HQ enthält Mails, Chats und Zugänge – hier geht nur raus,
 * was wir ausdrücklich bauen (Fehlerart, gesäuberte erste Zeile der Meldung, Stack mit Datei/Funktion/Zeile, Rolle, Route).
 * Keine Anfrage-Kopfzeilen, keine Bodys, keine Adressen mit Abfrage-Teil, keine Personen, keine Variablen.
 *
 * Ohne HQ_SENTRY_DSN (nicht zu verwechseln mit SENTRY_AUTH_TOKEN/SENTRY_ORG zum Lesen in „Zahlen“) tut nichts etwas.
 * Nichts hier wirft, ein Fehler beim Melden darf nie den Fehler ersetzen, den wir melden wollen.
 */

export type Dsn = { schluessel: string; url: string; dsn: string };

/** https://<schluessel>@<host>/<projekt-id> → Envelope-Adresse */
export function dsnZerlegen(roh: string | undefined | null): Dsn | null {
  const text = (roh ?? "").trim();
  if (!text) return null;
  try {
    const u = new URL(text);
    const projekt = u.pathname.replace(/^\/+|\/+$/g, "");
    if (u.protocol !== "https:" || !u.username || !/^\d+$/.test(projekt)) return null;
    return { schluessel: u.username, url: `https://${u.host}/api/${projekt}/envelope/`, dsn: text };
  } catch {
    return null;
  }
}

const MAIL = /[^\s@<>"'()]+@[^\s@<>"'()]+\.[a-z]{2,}/gi;
const LANGES_GEHEIMNIS = /\b(?:[A-Za-z0-9_-]{28,}|[a-f0-9]{16,})\b/g;
const BEARER = /\b(Bearer|Basic)\s+\S+/gi;
const ABFRAGE = /(https?:\/\/[^\s"'<>?#]+)[?#][^\s"'<>]*/gi;

/** Eine Zeile Text säubern: keine Mails, Tokens, Abfrage-Teile; höchstens 300 Zeichen */
export function textSaeubern(roh: unknown, max = 300): string {
  const text = typeof roh === "string" ? roh : roh instanceof Error ? roh.message : String(roh ?? "");
  // erste Zeile; Datenbank-Fehler hängen Abfrage und Parameter an – davon nie etwas mitschicken
  let z = text.split("\n")[0] ?? "";
  z = z.replace(/\b(params?|parameters?|values?)\s*:.*$/i, "$1: …").replace(/\bFailed query:.*$/i, "Failed query: …");
  z = z.replace(BEARER, "$1 …").replace(ABFRAGE, "$1").replace(MAIL, "[mail]").replace(LANGES_GEHEIMNIS, "[…]");
  return z.length > max ? `${z.slice(0, max)}…` : z;
}

/** Ein Pfad ohne Abfrage-Teil und ohne lange Kennungen (z. B. Einladungs-Tokens) */
export function pfadSaeubern(roh: string): string {
  return roh.split(/[?#]/)[0]!.replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, "/[id]").slice(0, 200);
}

export type Frame = { filename?: string; function?: string; lineno?: number; colno?: number; in_app?: boolean };

/** Stack: nur Datei (ohne Verzeichnis-Kopf), Funktion, Zeile; höchstens 40 Zeilen */
export function stackZerlegen(stack: string | undefined): Frame[] {
  if (!stack) return [];
  const frames: Frame[] = [];
  for (const zeile of stack.split("\n").slice(1)) {
    const m = /^\s*at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?$/.exec(zeile);
    if (!m) continue;
    const datei = m[2]!.replace(/^file:\/\//, "").replace(/^.*\/(app|node_modules)\//, (_, a: string) => (a === "node_modules" ? "node_modules/" : ""));
    frames.push({
      filename: datei,
      function: m[1] ? textSaeubern(m[1], 120) : undefined,
      lineno: Number(m[3]),
      colno: Number(m[4]),
      in_app: !datei.startsWith("node_modules/") && !datei.startsWith("node:"),
    });
  }
  // Sentry will die älteste Zeile zuerst
  return frames.slice(0, 40).reverse();
}

export type Merkmale = Record<string, string>;

/** Das Ereignis, so wie es an Sentry geht (reine Funktion, damit testbar) */
export function ereignisBauen(fehler: unknown, merkmale: Merkmale, optionen: { release?: string; umgebung?: string; zeit?: number } = {}) {
  const f = fehler instanceof Error ? fehler : null;
  // drizzle verpackt den eigentlichen Datenbank-Fehler in cause
  const ursache = f?.cause instanceof Error ? f.cause : f;
  const art = ursache?.name || (typeof fehler === "string" ? "Error" : "Fehler");
  const wert = textSaeubern(ursache ?? fehler);
  const digest = (fehler as { digest?: string } | null)?.digest;
  const tags: Merkmale = { ...merkmale };
  if (digest && /^\d{1,20}$/.test(digest)) tags.fehler_nr = digest;
  return {
    event_id: crypto.randomUUID().replaceAll("-", ""),
    timestamp: (optionen.zeit ?? Date.now()) / 1000,
    platform: "node",
    level: "error",
    environment: optionen.umgebung ?? "team.prepped.at",
    release: optionen.release || undefined,
    server_name: "hq",
    tags,
    exception: { values: [{ type: art, value: wert, stacktrace: { frames: stackZerlegen(ursache?.stack) } }] },
    // Gruppierung: Art + Ort der obersten eigenen Zeile + gesäuberte Meldung
    fingerprint: [art, wert],
  };
}

export function envelopeBauen(dsn: Dsn, ereignis: ReturnType<typeof ereignisBauen>): string {
  return [
    JSON.stringify({ event_id: ereignis.event_id, dsn: dsn.dsn, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(ereignis),
  ].join("\n");
}

/** Bremse: dieselbe Meldung höchstens einmal pro Minute, insgesamt höchstens 30 pro Minute */
const zuletzt = new Map<string, number>();
let fenster = { start: 0, anzahl: 0 };
export function bremseTesten(schluessel: string, jetzt = Date.now()): boolean {
  if (jetzt - fenster.start > 60_000) fenster = { start: jetzt, anzahl: 0 };
  if (fenster.anzahl >= 30) return false;
  const vorher = zuletzt.get(schluessel);
  if (vorher !== undefined && jetzt - vorher < 60_000) return false;
  if (zuletzt.size > 200) zuletzt.clear();
  zuletzt.set(schluessel, jetzt);
  fenster.anzahl += 1;
  return true;
}
export function bremseZuruecksetzen() {
  zuletzt.clear();
  fenster = { start: 0, anzahl: 0 };
}

export type Sender = (url: string, init: RequestInit) => Promise<unknown>;

/** Fehler melden. Rückgabe: true, wenn abgeschickt wurde. Wirft nie. */
export async function fehlerMelden(fehler: unknown, merkmale: Merkmale = {}, env: Record<string, string | undefined> = process.env, sender: Sender = (u, i) => fetch(u, i)): Promise<boolean> {
  try {
    const dsn = dsnZerlegen(env.HQ_SENTRY_DSN);
    if (!dsn) return false;
    const ereignis = ereignisBauen(fehler, { rolle: (env.HQ_ROLLE ?? "").trim() || "web", ...merkmale }, { release: env.SENTRY_RELEASE });
    if (!bremseTesten(`${ereignis.fingerprint.join("|")}|${merkmale.route ?? ""}`)) return false;
    await sender(dsn.url, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_client=prepped-hq/1, sentry_key=${dsn.schluessel}`,
      },
      body: envelopeBauen(dsn, ereignis),
      signal: AbortSignal.timeout(8_000),
    });
    return true;
  } catch {
    return false;
  }
}
