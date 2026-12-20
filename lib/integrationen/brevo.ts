/**
 * Brevo (docs/MAIL.md): Absender anlegen, damit Mails von neuen Adressen über das SMTP-Relay laufen. Das Relay selbst
 * (Stalwart → smtp-relay.brevo.com:587) wird einmal in Stalwart eingetragen (scripts/mail-einrichten.ts). Das HTTP steckt in
 * EINER austauschbaren Funktion (`brevoHttpSetzen`), damit Tests nie Brevo ansprechen.
 *
 * STAND: gegen echtes Brevo NICHT geprüft. Quelle: developers.brevo.com/reference/create-sender (POST /v3/senders, Header
 * `api-key`, Body `name` und `email`, Antwort 201 mit `id`) und get-senders (GET /v3/senders).
 */

export type BrevoHttp = (url: string, init?: RequestInit) => Promise<Response>;
const echtesHttp: BrevoHttp = (url, init) => fetch(url, init);
let http: BrevoHttp = echtesHttp;

export function brevoHttpSetzen(f?: BrevoHttp): void {
  http = f ?? echtesHttp;
}

const API = "https://api.brevo.com/v3";

export const brevoApiEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.BREVO_API_KEY);

export class BrevoFehler extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
    this.name = "BrevoFehler";
  }
}

async function aufruf<T>(methode: string, pfad: string, body?: unknown, env: NodeJS.ProcessEnv = process.env): Promise<T | null> {
  if (!env.BREVO_API_KEY) throw new BrevoFehler("BREVO_API_KEY fehlt in der .env am Server.");
  let antwort: Response;
  try {
    antwort = await http(`${API}${pfad}`, {
      method: methode,
      headers: { "api-key": env.BREVO_API_KEY, accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new BrevoFehler("Brevo ist nicht erreichbar.");
  }
  const text = await antwort.text();
  if (!antwort.ok) {
    let grund = "";
    try { grund = (JSON.parse(text) as { message?: string }).message ?? ""; } catch { /* kein JSON */ }
    throw new BrevoFehler(`Brevo antwortet mit ${antwort.status}${grund ? `: ${grund}` : ""}`, antwort.status);
  }
  return text ? (JSON.parse(text) as T) : null;
}

export type Absender = { id: number; email: string; name: string; active?: boolean };

export async function absenderLesen(env?: NodeJS.ProcessEnv): Promise<Absender[]> {
  const r = await aufruf<{ senders?: Absender[] }>("GET", "/senders", undefined, env);
  return r?.senders ?? [];
}

/** Legt den Absender an, wenn es ihn noch nicht gibt (zweimal anlegen ist unschädlich). Rückgabe: Id und ob er neu war. */
export async function absenderAnlegen(p: { name: string; email: string }, env?: NodeJS.ProcessEnv): Promise<{ id: string; neu: boolean }> {
  const vorhanden = (await absenderLesen(env)).find((s) => s.email.toLowerCase() === p.email.toLowerCase());
  if (vorhanden) return { id: String(vorhanden.id), neu: false };
  const r = await aufruf<{ id?: number }>("POST", "/senders", { name: p.name, email: p.email }, env);
  if (r?.id === undefined) throw new BrevoFehler("Brevo hat den Absender nicht angelegt.");
  return { id: String(r.id), neu: true };
}
