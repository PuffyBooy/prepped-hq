import { bremseGreift, ipVon } from "@/lib/ki/bremse";
import { formularLesen } from "@/lib/ki/formular";
import { json, OFFEN, optionen } from "@/lib/ki/http";
import { OAuthFehler, tokenAusgeben } from "@/lib/ki/oauth";

export const dynamic = "force-dynamic";
export const OPTIONS = optionen;

/** Token-Endpunkt: authorization_code (mit PKCE) und refresh_token (mit Rotation). Antworten nie zwischenspeichern. */
export async function POST(anfrage: Request) {
  if (bremseGreift(`tok:${ipVon(anfrage.headers)}`, 60)) return json({ error: "temporarily_unavailable", error_description: "Zu viele Anfragen." }, 429, { ...OFFEN });
  const p = await formularLesen(anfrage);
  if (!p) return json({ error: "invalid_request", error_description: "Die Anfrage ist ungültig." }, 400, { ...OFFEN });
  // Manche KI-Dienste schicken die client_id im Kopf (HTTP Basic) statt im Rumpf. Ein Geheimnis gibt es nicht (öffentlicher Client, PKCE), es wird ignoriert.
  if (!p.client_id) {
    const m = /^Basic\s+(.+)$/i.exec(anfrage.headers.get("authorization") ?? "");
    const id = m?.[1] ? Buffer.from(m[1], "base64").toString("utf8").split(":")[0] : "";
    if (id) p.client_id = decodeURIComponent(id);
  }
  try {
    return json(await tokenAusgeben(p), 200, { ...OFFEN });
  } catch (f) {
    if (f instanceof OAuthFehler) return json({ error: f.fehler, error_description: f.message }, f.status, { ...OFFEN });
    console.error("OAuth-Token fehlgeschlagen:", f instanceof Error ? f.message : f);
    return json({ error: "server_error" }, 500, { ...OFFEN });
  }
}
