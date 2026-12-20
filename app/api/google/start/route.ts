import { randomBytes } from "node:crypto";
import { autorisierungsUrl, googleEingerichtet, hqUrl, STATE_COOKIE } from "@/lib/integrationen/google-kalender";
import { schreibenPruefen } from "@/lib/kalender/zugriff";
import { aktuellerZugriff } from "@/lib/sitzung";
import { fehlerText } from "@/lib/aktion";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";

export const dynamic = "force-dynamic";

const weiter = (pfad: string, extra: Record<string, string> = {}) => new Response(null, { status: 302, headers: { location: `${hqUrl()}${pfad}`, "cache-control": "no-store", ...extra } });

/**
 * Start der Google-Verbindung: GET /api/google/start. Nur angemeldet, nur mit Recht „Kalender“ (voll, nicht extern) und nur,
 * wenn Google eingerichtet ist (sonst zurück zur Seite mit dem Hinweis). Schickt die Person zu Google zum Erlauben.
 */
export async function GET() {
  const z = await aktuellerZugriff();
  if (!z) return weiter("/anmelden");
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) return weiter("/konto?pflicht=1");
  try {
    schreibenPruefen(z);
  } catch (fehler) {
    console.error("Google-Start abgelehnt:", fehlerText(fehler));
    return weiter("/kalender?google=kein-recht");
  }
  if (!googleEingerichtet()) return weiter("/kalender?google=nicht-eingerichtet");
  const state = randomBytes(24).toString("hex");
  const sicher = hqUrl().startsWith("https://") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      location: autorisierungsUrl(state),
      "cache-control": "no-store",
      "set-cookie": `${STATE_COOKIE}=${state}; HttpOnly; SameSite=Lax; Path=/api/google; Max-Age=600${sicher}`,
    },
  });
}
