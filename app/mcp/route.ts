import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { bremseGreift, ipVon } from "@/lib/ki/bremse";
import { herkunftErlaubt, json, metadatenAdresse } from "@/lib/ki/http";
import { mcpBehandeln } from "@/lib/ki/mcp";
import { bearerAus } from "@/lib/ki/oauth-regeln";
import { sitzungPruefen } from "@/lib/ki/oauth";
import { aktionSchreiben } from "@/lib/ki/protokoll";
import { KI_NAME } from "@/lib/ki/regeln";

export const dynamic = "force-dynamic";

const MAX_BYTES = 256 * 1024;

const nichtAngemeldet = (beschreibung = "Bitte melde dich an (OAuth).") =>
  json({ error: "unauthorized", error_description: beschreibung }, 401, { "www-authenticate": `Bearer resource_metadata="${metadatenAdresse()}", scope="hq"` });

/**
 * MCP-Endpunkt (Streamable HTTP): POST mit einer JSON-RPC-Nachricht. Angemeldet wird mit dem OAuth-Token einer Verbindung
 * (Authorization: Bearer …). Das Token wird bei JEDEM Aufruf gegen die Datenbank geprüft: Wer „Trennen“ klickt, ist sofort draußen.
 * GET (Server-Stream) gibt es nicht: 405, wie es die Spezifikation für Server ohne eigene Nachrichten erlaubt.
 */
export async function POST(anfrage: Request) {
  if (!herkunftErlaubt(anfrage.headers.get("origin"))) return json({ error: "forbidden", error_description: "Diese Herkunft ist nicht erlaubt." }, 403);
  if (bremseGreift(`mcp:${ipVon(anfrage.headers)}`, 300)) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
  const token = bearerAus(anfrage.headers.get("authorization"));
  // Abgelehnte Aufrufe ohne gültiges Token stehen nur im Container-Log (nie das Token selbst), damit man bei „Auth required“ nicht raten muss
  const abgelehnt = (grund: string) => console.warn(`MCP 401: ${grund} | Herkunft: ${anfrage.headers.get("origin") ?? "-"} | Gerät: ${(anfrage.headers.get("user-agent") ?? "-").slice(0, 60)}`);
  if (!token) { abgelehnt(anfrage.headers.get("authorization") ? "Authorization-Kopf ist kein Bearer-Token" : "kein Authorization-Kopf"); return nichtAngemeldet(); }
  const s = await sitzungPruefen(token);
  if (!s) { abgelehnt("Token unbekannt, abgelaufen oder Verbindung getrennt"); return nichtAngemeldet("Das Token ist ungültig, abgelaufen oder die Verbindung wurde getrennt."); }
  if ("abgewiesen" in s) {
    // Jeder Aufruf steht im Protokoll, auch der abgewiesene
    const [k] = await db().select({ name: konto.name }).from(konto).where(and(eq(konto.id, s.kontoId)));
    await aktionSchreiben({ verbindungId: s.verbindungId, kontoId: s.kontoId, akteur: { id: s.kontoId, name: k?.name ?? "Unbekannt" }, ki: s.ki, kiName: KI_NAME[s.ki], werkzeug: "-", bereich: "allgemein", art: "lesen", was: `Aufruf abgewiesen: ${s.abgewiesen}`, status: "abgewiesen" }).catch(() => undefined);
    return json({ error: "forbidden", error_description: s.abgewiesen }, 403);
  }
  const laenge = Number(anfrage.headers.get("content-length") ?? 0);
  if (laenge > MAX_BYTES) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Anfrage zu groß." } }, 413);
  let rumpf: unknown;
  try {
    const text = await anfrage.text();
    if (text.length > MAX_BYTES) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Anfrage zu groß." } }, 413);
    rumpf = JSON.parse(text);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Kein gültiges JSON." } }, 400);
  }
  try {
    const r = await mcpBehandeln(s, rumpf);
    if (r.antwort === null) return new Response(null, { status: r.status, headers: { "cache-control": "no-store" } });
    return json(r.antwort, r.status);
  } catch (f) {
    console.error("MCP-Anfrage fehlgeschlagen:", f instanceof Error ? f.message : f);
    return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Interner Fehler." } }, 500);
  }
}

const nichtErlaubt = () => new Response(null, { status: 405, headers: { allow: "POST", "cache-control": "no-store" } });
export const GET = nichtErlaubt;
export const DELETE = nichtErlaubt;
