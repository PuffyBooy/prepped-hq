import { basisUrl } from "@/lib/auth";

/** Gemeinsame Kopfzeilen der OAuth- und MCP-Antworten */
export const OHNE_CACHE = { "cache-control": "no-store", pragma: "no-cache" } as const;
/** Öffentliche OAuth-Endpunkte (Metadaten, Registrierung, Token): Browser-Clients wie der MCP Inspector brauchen CORS. Es gibt keine Cookies. */
export const OFFEN = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version", "access-control-max-age": "86400" } as const;

export const json = (daten: unknown, status = 200, kopf: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json; charset=utf-8", ...OHNE_CACHE, ...kopf } });

export const optionen = (): Response => new Response(null, { status: 204, headers: { ...OFFEN } });

/** Adresse der Metadaten für den Kopf `WWW-Authenticate` (RFC 9728) */
export const metadatenAdresse = (): string => `${basisUrl()}/.well-known/oauth-protected-resource/mcp`;

/** Die Dienste, die MCP-Aufrufe mit eigenem Origin-Kopf schicken (ChatGPT tut das). Ohne gültiges Bearer-Token geht trotzdem nichts. */
export const KI_HERKUENFTE = ["https://chatgpt.com", "https://chat.openai.com", "https://claude.ai"] as const;

/** Erlaubte Herkunft (Origin) für /mcp: das HQ selbst, die bekannten KI-Dienste und was `HQ_MCP_ORIGINS` (kommagetrennt) nennt. Ohne Origin-Kopf (KI-Dienste rufen vom Server aus) ist es erlaubt. */
export function herkunftErlaubt(origin: string | null): boolean {
  if (!origin) return true;
  const erlaubt = new Set([new URL(basisUrl()).origin, ...KI_HERKUENFTE, ...(process.env.HQ_MCP_ORIGINS ?? "").split(",").map((x) => x.trim()).filter(Boolean)]);
  return erlaubt.has(origin);
}
