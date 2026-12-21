import { clientRegistrieren, OAuthFehler } from "@/lib/ki/oauth";
import { bremseGreift, ipVon } from "@/lib/ki/bremse";
import { json, OFFEN, optionen } from "@/lib/ki/http";

export const dynamic = "force-dynamic";
export const OPTIONS = optionen;

/** RFC 7591: Dynamic Client Registration. Eine KI meldet sich selbst an (öffentlicher Client, PKCE); verbunden ist sie erst nach der Zustimmung einer Person. */
export async function POST(anfrage: Request) {
  if (bremseGreift(`reg:${ipVon(anfrage.headers)}`, 20)) return json({ error: "temporarily_unavailable", error_description: "Zu viele Anfragen." }, 429, { ...OFFEN });
  let roh: unknown;
  try {
    const text = await anfrage.text();
    if (text.length > 20_000) return json({ error: "invalid_client_metadata", error_description: "Anfrage zu groß." }, 400, { ...OFFEN });
    roh = JSON.parse(text);
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Kein gültiges JSON." }, 400, { ...OFFEN });
  }
  try {
    return json(await clientRegistrieren(roh), 201, { ...OFFEN });
  } catch (f) {
    if (f instanceof OAuthFehler) return json({ error: f.fehler, error_description: f.message }, f.status, { ...OFFEN });
    console.error("OAuth-Registrierung fehlgeschlagen:", f instanceof Error ? f.message : f);
    return json({ error: "server_error" }, 500, { ...OFFEN });
  }
}
