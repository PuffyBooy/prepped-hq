import { codeTauschen, googleEingerichtet, GoogleFehler, hqUrl, kalenderMail, STATE_COOKIE } from "@/lib/integrationen/google-kalender";
import { verbindungSpeichern } from "@/lib/kalender/google-sync";
import { schreibenPruefen } from "@/lib/kalender/zugriff";
import { protokolliere } from "@/lib/protokoll";
import { aktuellerZugriff } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

function weiter(ergebnis: string): Response {
  const headers = new Headers({ location: `${hqUrl()}/kalender?google=${ergebnis}`, "cache-control": "no-store" });
  headers.append("set-cookie", `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/google; Max-Age=0`);
  return new Response(null, { status: 302, headers });
}

/**
 * Rückkehr von Google: GET /api/google/callback?code=…&state=…. Prüft zuerst, dass die Person angemeldet ist und der
 * `state` zum Cookie passt, tauscht dann den Code gegen Token und speichert sie verschlüsselt (nie im Klartext, nie im Log).
 */
export async function GET(anfrage: Request) {
  const z = await aktuellerZugriff();
  if (!z) return new Response(null, { status: 302, headers: { location: `${hqUrl()}/anmelden`, "cache-control": "no-store" } });
  const url = new URL(anfrage.url);
  const cookie = new RegExp(`(?:^|;\\s*)${STATE_COOKIE}=([^;]+)`).exec(anfrage.headers.get("cookie") ?? "")?.[1];
  const state = url.searchParams.get("state");
  if (!cookie || !state || cookie !== state) return weiter("state-falsch");
  if (url.searchParams.get("error")) return weiter("abgelehnt");
  const code = url.searchParams.get("code");
  if (!code) return weiter("abgelehnt");
  try {
    schreibenPruefen(z);
    if (!googleEingerichtet()) return weiter("nicht-eingerichtet");
    const token = await codeTauschen(code);
    const mail = await kalenderMail(token.zugriff);
    await verbindungSpeichern(z.konto.id, token, mail);
    await protokolliere(z.akteur, "Google Kalender verbunden", mail || z.konto.name, "kalender");
    return weiter("verbunden");
  } catch (fehler) {
    console.error("Google-Verbindung fehlgeschlagen:", fehler instanceof GoogleFehler ? fehler.message : fehler instanceof Error ? fehler.name : "unbekannt");
    return weiter("fehler");
  }
}
