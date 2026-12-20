import { bremseGreift, ipVon } from "@/lib/ki/bremse";
import { formularLesen } from "@/lib/ki/formular";
import { OFFEN, optionen } from "@/lib/ki/http";
import { tokenWiderrufen } from "@/lib/ki/oauth";

export const dynamic = "force-dynamic";
export const OPTIONS = optionen;

/** RFC 7009: Token widerrufen. Beendet die ganze Verbindung sofort. Die Antwort ist immer 200 (verrät nicht, ob es das Token gab). */
export async function POST(anfrage: Request) {
  const kopf = { ...OFFEN, "cache-control": "no-store" };
  if (bremseGreift(`wid:${ipVon(anfrage.headers)}`, 60)) return new Response(null, { status: 429, headers: kopf });
  const p = await formularLesen(anfrage);
  const token = p?.token;
  if (token && token.length < 300) {
    try {
      await tokenWiderrufen(token);
    } catch (f) {
      console.error("OAuth-Widerruf fehlgeschlagen:", f instanceof Error ? f.message : f);
    }
  }
  return new Response(null, { status: 200, headers: kopf });
}
