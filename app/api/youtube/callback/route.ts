import { youtubeEingerichtet, YoutubeFehler, YOUTUBE_STATE_COOKIE } from "@/lib/integrationen/youtube";
import { youtubeVerbinden } from "@/lib/social/ausgang";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";
import { aktuellerZugriff } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

const hqUrl = (): string => (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");

function weiter(ergebnis: string): Response {
  const headers = new Headers({ location: `${hqUrl()}/social?youtube=${ergebnis}`, "cache-control": "no-store" });
  headers.append("set-cookie", `${YOUTUBE_STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/youtube; Max-Age=0${hqUrl().startsWith("https://") ? "; Secure" : ""}`);
  return new Response(null, { status: 302, headers });
}

/**
 * Rückkehr von Google: GET /api/youtube/callback?code=…&state=…. Prüft, dass der Owner angemeldet ist und der `state` zum Cookie passt,
 * tauscht den Code gegen Token und speichert sie verschlüsselt (nie im Klartext, nie im Log).
 */
export async function GET(anfrage: Request) {
  const z = await aktuellerZugriff();
  if (!z) return new Response(null, { status: 302, headers: { location: `${hqUrl()}/anmelden`, "cache-control": "no-store" } });
  const url = new URL(anfrage.url);
  const cookie = new RegExp(`(?:^|;\\s*)${YOUTUBE_STATE_COOKIE}=([^;]+)`).exec(anfrage.headers.get("cookie") ?? "")?.[1];
  const state = url.searchParams.get("state");
  if (!cookie || !state || cookie !== state) return weiter("state-falsch");
  if (url.searchParams.get("error")) return weiter("abgelehnt");
  const code = url.searchParams.get("code");
  if (!code) return weiter("abgelehnt");
  if (!z.istOwner || ((await zfaPflichtAn()) && !hatZweitenFaktor(z))) return weiter("kein-recht");
  try {
    if (!youtubeEingerichtet()) return weiter("nicht-eingerichtet");
    await youtubeVerbinden(z.akteur, code);
    return weiter("verbunden");
  } catch (fehler) {
    console.error("YouTube-Verbindung fehlgeschlagen:", fehler instanceof YoutubeFehler ? fehler.message : fehler instanceof Error ? fehler.name : "unbekannt");
    return weiter(fehler instanceof YoutubeFehler && /keinen YouTube-Kanal/.test(fehler.message) ? "kein-kanal" : "fehler");
  }
}
