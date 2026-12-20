import { markeDateiLesen } from "@/lib/marke/lesen";
import { medienLesen } from "@/lib/dateien-speicher";
import { hatZweitenFaktor, KeinZugriffFehler, zfaPflichtAn } from "@/lib/rechte";
import { socialDateiLesen } from "@/lib/social/lesen";
import { aktuellerZugriff } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

/**
 * Datei aus Social Media (art=social) oder dem Marken-Ordner (art=marke) ausliefern: GET /api/medien/<art>/<id>. Immer mit
 * Rechte-Prüfung; wer die Datei nicht sehen darf, bekommt 404, als gäbe es sie nicht. Bilder und Videos werden mit ihrem erkannten
 * Typ gezeigt, nie als Seite im HQ-Ursprung (Sandbox-Regel), mit ?laden=1 als Download.
 */
export async function GET(anfrage: Request, { params }: { params: Promise<{ art: string; id: string }> }) {
  const person = await aktuellerZugriff();
  if (!person) return Response.json({ fehler: "Nicht angemeldet." }, { status: 401, headers: kopf });
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(person)) return Response.json({ fehler: "Richte zuerst 2FA ein." }, { status: 403, headers: kopf });
  const { art, id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || (art !== "social" && art !== "marke")) return new Response("Nicht gefunden.", { status: 404, headers: kopf });
  try {
    const d = art === "social" ? await socialDateiLesen(person, id) : await markeDateiLesen(person, id);
    const inhalt = await medienLesen(d.pfad);
    const laden = new URL(anfrage.url).searchParams.get("laden") === "1";
    const zeigbar = d.mime.startsWith("image/") || d.mime.startsWith("video/");
    return new Response(new Uint8Array(inhalt), {
      headers: {
        ...kopf,
        "content-type": zeigbar ? d.mime : "application/octet-stream",
        "content-disposition": `${zeigbar && !laden ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.name)}`,
        "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'",
      },
    });
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return new Response("Nicht gefunden.", { status: 404, headers: kopf });
    return new Response("Nicht gefunden.", { status: 404, headers: kopf });
  }
}
