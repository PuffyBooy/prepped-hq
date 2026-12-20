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
  try {
    return json(await tokenAusgeben(p), 200, { ...OFFEN });
  } catch (f) {
    if (f instanceof OAuthFehler) return json({ error: f.fehler, error_description: f.message }, f.status, { ...OFFEN });
    console.error("OAuth-Token fehlgeschlagen:", f instanceof Error ? f.message : f);
    return json({ error: "server_error" }, 500, { ...OFFEN });
  }
}
