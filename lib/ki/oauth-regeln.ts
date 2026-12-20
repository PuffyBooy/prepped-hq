import { createHash, timingSafeEqual } from "node:crypto";
import type { KiArt } from "./regeln";

/**
 * Reine Regeln des OAuth-2.1-Servers (ohne Datenbank, gut testbar): PKCE, Weiterleitungs-Adressen, Metadaten, Token-Laufzeiten.
 * Grundlage: MCP-Spezifikation „Authorization“ (OAuth 2.1, RFC 9728 Protected Resource Metadata, RFC 8414 Server-Metadaten,
 * RFC 7591 Dynamic Client Registration, RFC 8707 Resource Indicators, PKCE mit S256).
 */

export const CODE_MINUTEN = 5;
export const ZUGRIFF_MINUTEN = 60;
export const REFRESH_TAGE = 30;
export const SCOPE = "hq";
export const MAX_REDIRECT_URIS = 5;

/** PKCE: code_challenge = BASE64URL(SHA256(code_verifier)). Nur S256 ist erlaubt (kein „plain“). */
export function challengeVon(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Der Verifier muss 43 bis 128 Zeichen aus A–Z a–z 0–9 - . _ ~ haben (RFC 7636) und zur Challenge passen */
export function pkceStimmt(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const soll = Buffer.from(challenge);
  const ist = Buffer.from(challengeVon(verifier));
  return soll.length === ist.length && timingSafeEqual(soll, ist);
}

/** Eine Challenge ist 43 Zeichen Base64url (SHA-256) */
export const challengeGueltig = (c: string): boolean => /^[A-Za-z0-9\-_]{43}$/.test(c);

const VERBOTENE_SCHEMEN = new Set(["javascript", "data", "file", "vbscript", "blob", "about", "ftp", "ws", "wss"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Weiterleitungs-Adressen: https überall, http nur auf dem eigenen Rechner (Claude Code, Inspector), eigene App-Schemen
 * (z. B. cursor://…) erlaubt; nie mit Fragment, nie gefährliche Schemen.
 */
export function redirectUriGueltig(roh: string): boolean {
  if (roh.length > 500) return false;
  let u: URL;
  try {
    u = new URL(roh);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  const schema = u.protocol.replace(/:$/, "").toLowerCase();
  if (VERBOTENE_SCHEMEN.has(schema)) return false;
  if (schema === "https") return true;
  if (schema === "http") return LOOPBACK.has(u.hostname.toLowerCase());
  return /^[a-z][a-z0-9+.-]*$/.test(schema);
}

/** Der Client darf nur Adressen benutzen, die er bei der Registrierung angegeben hat (genau gleich; bei localhost darf der Port wechseln) */
export function redirectUriErlaubt(uri: string, registriert: readonly string[]): boolean {
  if (registriert.includes(uri)) return true;
  try {
    const u = new URL(uri);
    if (u.protocol !== "http:" || !LOOPBACK.has(u.hostname.toLowerCase())) return false;
    return registriert.some((r) => {
      try {
        const x = new URL(r);
        return x.protocol === "http:" && x.hostname === u.hostname && x.pathname === u.pathname && x.search === u.search;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

/** Welche KI ist das? Nur eine Schätzung aus Name und Adresse, für die Anzeige und „erlaubte KIs“ */
export function kiVonClient(name: string, uris: readonly string[]): KiArt {
  const text = `${name} ${uris.join(" ")}`.toLowerCase();
  if (/chatgpt|openai/.test(text)) return "chatgpt";
  if (/claude|anthropic/.test(text)) return "claude";
  return "andere";
}

/** Die Adresse des MCP-Servers (ohne Schrägstrich am Ende) */
export const mcpAdresse = (basis: string): string => `${basis.replace(/\/$/, "")}/mcp`;

/** `resource` (RFC 8707) muss, wenn angegeben, genau dieser MCP-Server sein */
export function ressourceOk(ressource: string | null | undefined, basis: string): boolean {
  if (!ressource) return true;
  return ressource.replace(/\/$/, "") === mcpAdresse(basis);
}

export function geschuetzteRessourceMetadaten(basis: string) {
  const b = basis.replace(/\/$/, "");
  return {
    resource: mcpAdresse(b),
    authorization_servers: [b],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Prepped HQ",
  };
}

export function serverMetadaten(basis: string) {
  const b = basis.replace(/\/$/, "");
  return {
    issuer: b,
    authorization_endpoint: `${b}/oauth/autorisieren`,
    token_endpoint: `${b}/oauth/token`,
    registration_endpoint: `${b}/oauth/registrieren`,
    revocation_endpoint: `${b}/oauth/widerrufen`,
    scopes_supported: [SCOPE],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
  };
}

/** `Authorization: Bearer <token>` */
export function bearerAus(kopf: string | null): string | null {
  const m = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)$/i.exec((kopf ?? "").trim());
  return m?.[1] ?? null;
}
