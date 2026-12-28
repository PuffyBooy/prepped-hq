import { randomBytes } from "node:crypto";
import { youtubeAutorisierungsUrl, youtubeEingerichtet, YOUTUBE_STATE_COOKIE } from "@/lib/integrationen/youtube";
import { aktuellerZugriff } from "@/lib/sitzung";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";

export const dynamic = "force-dynamic";

const hqUrl = (): string => (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
const weiter = (pfad: string, extra: Record<string, string> = {}) => new Response(null, { status: 302, headers: { location: `${hqUrl()}${pfad}`, "cache-control": "no-store", ...extra } });

/**
 * Start der YouTube-Verbindung: GET /api/youtube/start. Nur der Owner (der Kanal gehört der Firma, nicht einer Person), nur angemeldet
 * und nur, wenn Google eingerichtet ist. Schickt zu Google zum Erlauben; danach kommt Google zu /api/youtube/callback zurück.
 */
export async function GET() {
  const z = await aktuellerZugriff();
  if (!z) return weiter("/anmelden");
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) return weiter("/konto?pflicht=1");
  if (!z.istOwner) return weiter("/social?youtube=kein-recht");
  if (!youtubeEingerichtet()) return weiter("/social?youtube=nicht-eingerichtet");
  const state = randomBytes(24).toString("hex");
  const sicher = hqUrl().startsWith("https://") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: { location: youtubeAutorisierungsUrl(state), "cache-control": "no-store", "set-cookie": `${YOUTUBE_STATE_COOKIE}=${state}; HttpOnly; SameSite=Lax; Path=/api/youtube; Max-Age=600${sicher}` },
  });
}
