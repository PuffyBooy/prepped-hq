import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { basisUrl } from "@/lib/auth";
import { db } from "@/lib/db";
import { kiClient, kiCode, kiToken, kiVerbindung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { z as zod } from "zod";
import { erlaubteKisLesen, personLesen, werDarfLesen } from "./einstellungen";
import {
  challengeGueltig, CODE_MINUTEN, kiVonClient, MAX_REDIRECT_URIS, pkceStimmt, redirectUriErlaubt, redirectUriGueltig, REFRESH_TAGE, ressourceOk, SCOPE, ZUGRIFF_MINUTEN,
} from "./oauth-regeln";
import { darfVerbinden, KI_NAME, type KiArt } from "./regeln";
import { neuesToken, tokenHash } from "./token";

/**
 * OAuth-2.1-Server für den MCP-Endpunkt (docs/ARCHITEKTUR.md, „KI verbinden“): Authorization-Code mit PKCE (S256), Dynamic Client
 * Registration, Refresh-Tokens mit Rotation. Alle Tokens und Codes liegen NUR als Hash in der Datenbank; „Trennen“ löscht die
 * Tokens, danach ist jede Anfrage sofort abgewiesen (die Prüfung läuft bei jedem Aufruf gegen die Datenbank, nichts wird zwischengespeichert).
 * Fehler folgen RFC 6749 (error + error_description), der Text ist für Menschen auf Deutsch.
 */

export class OAuthFehler extends Error {
  constructor(public fehler: string, beschreibung: string, public status = 400) {
    super(beschreibung);
    this.name = "OAuthFehler";
  }
}

/** Höchstens so viele neue Clients pro Stunde (die Registrierung ist offen, damit KIs sich selbst anmelden können) */
const MAX_CLIENTS_STUNDE = 60;
const MAX_CLIENTS_GESAMT = 500;

const registrierung = zod.object({
  client_name: zod.string().trim().max(100).optional(),
  redirect_uris: zod.array(zod.string().max(500)).min(1).max(MAX_REDIRECT_URIS),
  token_endpoint_auth_method: zod.string().optional(),
}).loose();

/** RFC 7591: Eine KI meldet sich als Client an. Öffentlicher Client ohne Geheimnis (Schutz durch PKCE). */
export async function clientRegistrieren(roh: unknown) {
  const p = registrierung.safeParse(roh);
  if (!p.success) throw new OAuthFehler("invalid_client_metadata", "redirect_uris fehlt oder ist ungültig.");
  const uris = [...new Set(p.data.redirect_uris)];
  if (!uris.every(redirectUriGueltig)) throw new OAuthFehler("invalid_redirect_uri", "Eine Weiterleitungs-Adresse ist nicht erlaubt (https, oder http nur auf localhost).");
  const [stunde] = await db().select({ n: count() }).from(kiClient).where(gt(kiClient.erstelltAm, new Date(Date.now() - 3_600_000)));
  const [gesamt] = await db().select({ n: count() }).from(kiClient);
  if ((stunde?.n ?? 0) >= MAX_CLIENTS_STUNDE || (gesamt?.n ?? 0) >= MAX_CLIENTS_GESAMT) throw new OAuthFehler("temporarily_unavailable", "Zu viele Anmeldungen, bitte später noch einmal.", 429);
  const name = p.data.client_name || "KI";
  const clientId = `hqclient_${randomBytes(16).toString("base64url")}`;
  await db().insert(kiClient).values({ clientId, name, redirectUrisJson: JSON.stringify(uris), ki: kiVonClient(name, uris) });
  return {
    client_id: clientId,
    client_name: name,
    redirect_uris: uris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope: SCOPE,
    client_id_issued_at: Math.floor(Date.now() / 1000),
  };
}

export type Client = { clientId: string; name: string; ki: KiArt; redirectUris: string[] };

export async function clientLesen(clientId: string): Promise<Client | null> {
  const [c] = await db().select().from(kiClient).where(eq(kiClient.clientId, clientId));
  if (!c) return null;
  let uris: string[] = [];
  try {
    const x: unknown = JSON.parse(c.redirectUrisJson);
    if (Array.isArray(x)) uris = x.filter((u): u is string => typeof u === "string");
  } catch { /* leer lassen */ }
  return { clientId: c.clientId, name: c.name, ki: c.ki === "claude" || c.ki === "chatgpt" ? c.ki : "andere", redirectUris: uris };
}

export type Anfrage = { clientId: string; redirectUri: string; challenge: string; methode: string; ressource: string | null; state: string | null };

/**
 * Prüft die Parameter der Autorisierungs-Anfrage. Bei einem falschen client_id oder einer falschen redirect_uri darf NICHT dorthin
 * weitergeleitet werden (RFC 6749 4.1.2.1): dann bekommt nur die Person eine Fehlerseite.
 */
export async function anfragePruefen(p: Record<string, string | undefined>): Promise<{ client: Client; anfrage: Anfrage }> {
  const clientId = p.client_id ?? "";
  const client = clientId ? await clientLesen(clientId) : null;
  if (!client) throw new OAuthFehler("invalid_client", "Diese KI ist nicht bei Prepped HQ angemeldet. Bitte verbinde sie noch einmal von vorn.");
  const redirectUri = p.redirect_uri ?? "";
  if (!redirectUri || !redirectUriErlaubt(redirectUri, client.redirectUris)) throw new OAuthFehler("invalid_request", "Die Weiterleitungs-Adresse gehört nicht zu dieser KI.");
  if (p.response_type !== "code") throw new OAuthFehler("unsupported_response_type", "Nur response_type=code wird unterstützt.");
  if (!p.code_challenge || !challengeGueltig(p.code_challenge) || p.code_challenge_method !== "S256") throw new OAuthFehler("invalid_request", "PKCE mit S256 ist Pflicht (code_challenge und code_challenge_method=S256).");
  if (!ressourceOk(p.resource, basisUrl())) throw new OAuthFehler("invalid_target", "Die Ressource passt nicht zu diesem Server.");
  return { client, anfrage: { clientId, redirectUri, challenge: p.code_challenge, methode: "S256", ressource: p.resource ?? null, state: p.state ?? null } };
}

/** Darf diese Person gerade eine KI verbinden? (Owner-Einstellungen: wer, erlaubte KIs, Zugang entzogen) Gibt den Grund auf Deutsch zurück oder null. */
export async function verbindenVerboten(z: Zugriff, ki: KiArt): Promise<string | null> {
  const wer = await werDarfLesen();
  if (!darfVerbinden(wer, z.konto.rolleSchluessel === "extern", z.istOwner)) return wer === "niemand" ? "Gerade darf niemand eine KI verbinden. Das stellt der Owner unter „KI verbinden“ ein." : "Externe dürfen keine KI verbinden. Das stellt der Owner unter „KI verbinden“ ein.";
  if ((await personLesen(z.konto.id)).entzogen) return "Dein KI-Zugang wurde vom Owner entzogen.";
  if (!(await erlaubteKisLesen()).includes(ki)) return `${KI_NAME[ki]} ist im Team gerade nicht erlaubt. Das stellt der Owner unter „KI verbinden“ ein.`;
  return null;
}

/** Nach „Erlauben“: stellt den einmaligen Code aus. Der Aufrufer leitet danach mit code und state an redirect_uri weiter. */
export async function codeAusstellen(z: Zugriff, a: Anfrage, jetzt: Date = new Date()): Promise<string> {
  const client = await clientLesen(a.clientId);
  if (!client || !redirectUriErlaubt(a.redirectUri, client.redirectUris)) throw new OAuthFehler("invalid_request", "Diese Anfrage ist nicht gültig.");
  const verboten = await verbindenVerboten(z, client.ki);
  if (verboten) throw new OAuthFehler("access_denied", verboten, 403);
  const c = neuesToken("code");
  await db().insert(kiCode).values({
    codeHash: c.hash, clientId: a.clientId, kontoId: z.konto.id, redirectUri: a.redirectUri, codeChallenge: a.challenge,
    ressource: a.ressource ?? `${basisUrl()}/mcp`, bis: new Date(jetzt.getTime() + CODE_MINUTEN * 60_000),
  });
  return c.token;
}

export type TokenAntwort = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };

async function tokenPaar(verbindungId: string, jetzt: Date): Promise<TokenAntwort> {
  const zu = neuesToken("zugriff");
  const re = neuesToken("refresh");
  await db().insert(kiToken).values([
    { verbindungId, art: "zugriff", tokenHash: zu.hash, bis: new Date(jetzt.getTime() + ZUGRIFF_MINUTEN * 60_000) },
    { verbindungId, art: "refresh", tokenHash: re.hash, bis: new Date(jetzt.getTime() + REFRESH_TAGE * 86_400_000) },
  ]);
  return { access_token: zu.token, token_type: "Bearer", expires_in: ZUGRIFF_MINUTEN * 60, refresh_token: re.token, scope: SCOPE };
}

/** POST /oauth/token: grant_type authorization_code (mit PKCE) oder refresh_token (mit Rotation) */
export async function tokenAusgeben(p: Record<string, string | undefined>, jetzt: Date = new Date()): Promise<TokenAntwort> {
  const clientId = p.client_id ?? "";
  const client = clientId ? await clientLesen(clientId) : null;
  if (!client) throw new OAuthFehler("invalid_client", "Unbekannter Client.", 401);
  if (p.grant_type === "authorization_code") return codeEinloesen(client, p, jetzt);
  if (p.grant_type === "refresh_token") return refreshEinloesen(client, p, jetzt);
  throw new OAuthFehler("unsupported_grant_type", "Erlaubt sind authorization_code und refresh_token.");
}

async function codeEinloesen(client: Client, p: Record<string, string | undefined>, jetzt: Date): Promise<TokenAntwort> {
  const code = p.code ?? "";
  if (!code) throw new OAuthFehler("invalid_request", "code fehlt.");
  // Einmalig: Der Code wird beim Einlösen gelöscht (auch bei einem Fehler danach, damit ein geklauter Code nicht erneut versucht werden kann)
  const [c] = await db().delete(kiCode).where(eq(kiCode.codeHash, tokenHash(code))).returning();
  if (!c || c.bis.getTime() < jetzt.getTime() || c.clientId !== client.clientId) throw new OAuthFehler("invalid_grant", "Der Code ist ungültig oder abgelaufen.");
  if (!p.redirect_uri || p.redirect_uri !== c.redirectUri) throw new OAuthFehler("invalid_grant", "redirect_uri stimmt nicht.");
  if (!p.code_verifier || !pkceStimmt(p.code_verifier, c.codeChallenge)) throw new OAuthFehler("invalid_grant", "PKCE-Prüfung fehlgeschlagen.");
  if (p.resource && !ressourceOk(p.resource, basisUrl())) throw new OAuthFehler("invalid_target", "Die Ressource passt nicht zu diesem Server.");
  const z = await zugriffFuerKonto(c.kontoId, jetzt);
  if (!z) throw new OAuthFehler("invalid_grant", "Das Konto ist nicht mehr aktiv.");
  const verboten = await verbindenVerboten(z, client.ki);
  if (verboten) throw new OAuthFehler("access_denied", verboten, 403);

  // Dieselbe KI derselben Person: die bestehende Verbindung wird ersetzt (alte Tokens verfallen), es gibt keine Dopplungen
  const [alt] = await db().select().from(kiVerbindung).where(and(eq(kiVerbindung.kontoId, c.kontoId), eq(kiVerbindung.clientId, client.clientId), sql`${kiVerbindung.getrenntAm} is null`));
  let verbindungId: string;
  if (alt) {
    verbindungId = alt.id;
    await db().delete(kiToken).where(eq(kiToken.verbindungId, alt.id));
  } else {
    const [neu] = await db().insert(kiVerbindung).values({ kontoId: c.kontoId, clientId: client.clientId, ki: client.ki, name: client.name }).returning({ id: kiVerbindung.id });
    if (!neu) throw new Error("Verbindung wurde nicht angelegt.");
    verbindungId = neu.id;
    await protokolliere(z.akteur, "KI verbunden", `${client.name} (${KI_NAME[client.ki]})`, "ki");
  }
  return tokenPaar(verbindungId, jetzt);
}

async function refreshEinloesen(client: Client, p: Record<string, string | undefined>, jetzt: Date): Promise<TokenAntwort> {
  const token = p.refresh_token ?? "";
  if (!token) throw new OAuthFehler("invalid_request", "refresh_token fehlt.");
  // Rotation: Das alte Refresh-Token wird verbraucht, ein neues Paar ausgegeben
  const [t] = await db().delete(kiToken).where(and(eq(kiToken.tokenHash, tokenHash(token)), eq(kiToken.art, "refresh"))).returning();
  if (!t || t.bis.getTime() < jetzt.getTime()) throw new OAuthFehler("invalid_grant", "Das Refresh-Token ist ungültig oder abgelaufen.");
  const [v] = await db().select().from(kiVerbindung).where(eq(kiVerbindung.id, t.verbindungId));
  if (!v || v.clientId !== client.clientId || v.getrenntAm || v.gesperrt) throw new OAuthFehler("invalid_grant", "Diese Verbindung wurde getrennt.");
  const z = await zugriffFuerKonto(v.kontoId, jetzt);
  if (!z) throw new OAuthFehler("invalid_grant", "Das Konto ist nicht mehr aktiv.");
  if (await verbindenVerboten(z, client.ki)) throw new OAuthFehler("invalid_grant", "Diese KI darf gerade nicht verbunden sein.");
  await db().delete(kiToken).where(and(eq(kiToken.verbindungId, v.id), eq(kiToken.art, "zugriff")));
  return tokenPaar(v.id, jetzt);
}

export type Sitzung = { verbindungId: string; kontoId: string; ki: KiArt; name: string; z: Zugriff };

/**
 * Wer ruft gerade den MCP-Endpunkt auf? Bei JEDEM Aufruf neu aus der Datenbank (kein Zwischenspeicher): Wer getrennt wurde,
 * gesperrt ist, nicht mehr verbinden darf oder dessen Konto nicht mehr aktiv ist, wird abgewiesen. `null` = nicht angemeldet.
 */
export async function sitzungPruefen(token: string, jetzt: Date = new Date()): Promise<Sitzung | { abgewiesen: string; kontoId: string; verbindungId: string; ki: KiArt; name: string } | null> {
  const [t] = await db().select().from(kiToken).where(and(eq(kiToken.tokenHash, tokenHash(token)), eq(kiToken.art, "zugriff"), gt(kiToken.bis, jetzt)));
  if (!t) return null;
  const [v] = await db().select().from(kiVerbindung).where(eq(kiVerbindung.id, t.verbindungId));
  if (!v || v.getrenntAm) return null;
  const ki: KiArt = v.ki === "claude" || v.ki === "chatgpt" ? v.ki : "andere";
  const info = { kontoId: v.kontoId, verbindungId: v.id, ki, name: v.name };
  const z = await zugriffFuerKonto(v.kontoId, jetzt);
  if (!z) return { abgewiesen: "Das Konto ist nicht mehr aktiv.", ...info };
  if (v.gesperrt) return { abgewiesen: "Diese Verbindung ist gesperrt.", ...info };
  const verboten = await verbindenVerboten(z, ki);
  if (verboten) return { abgewiesen: verboten, ...info };
  await db().update(kiVerbindung).set({ zuletzt: jetzt }).where(eq(kiVerbindung.id, v.id));
  return { verbindungId: v.id, kontoId: v.kontoId, ki, name: v.name, z };
}

/** RFC 7009: Token widerrufen = die ganze Verbindung trennen. Antwortet immer gleich (verrät nicht, ob es das Token gab). */
export async function tokenWiderrufen(token: string, jetzt: Date = new Date()): Promise<void> {
  const [t] = await db().select().from(kiToken).where(eq(kiToken.tokenHash, tokenHash(token)));
  if (t) await verbindungBeenden(t.verbindungId, jetzt);
}

/** Tokens löschen und Verbindung als getrennt markieren (die Zeile bleibt für das Protokoll). Wirkt sofort. */
export async function verbindungBeenden(verbindungId: string, jetzt: Date = new Date()): Promise<void> {
  await db().delete(kiToken).where(eq(kiToken.verbindungId, verbindungId));
  await db().update(kiVerbindung).set({ getrenntAm: jetzt }).where(and(eq(kiVerbindung.id, verbindungId), sql`${kiVerbindung.getrenntAm} is null`));
}
