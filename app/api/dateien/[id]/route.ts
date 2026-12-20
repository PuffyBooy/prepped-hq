import { dateiLesen } from "@/lib/chat/dateien";
import { hatZweitenFaktor, KeinZugriffFehler, zfaPflichtAn } from "@/lib/rechte";
import { aktuellerZugriff } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

/**
 * Datei eines Chat-Kanals ausliefern: GET /api/dateien/<id>. Immer als Download (nie als Seite im HQ-Ursprung),
 * Bilder mit ihrem erkannten Typ. Wer nicht im Kanal ist, bekommt 404, als gäbe es die Datei nicht.
 */
export async function GET(_anfrage: Request, { params }: { params: Promise<{ id: string }> }) {
  const person = await aktuellerZugriff();
  if (!person) return Response.json({ fehler: "Nicht angemeldet." }, { status: 401, headers: kopf });
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(person)) return Response.json({ fehler: "Richte zuerst 2FA ein." }, { status: 403, headers: kopf });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Nicht gefunden.", { status: 404, headers: kopf });
  try {
    const d = await dateiLesen(person, id);
    const bild = d.mime.startsWith("image/");
    return new Response(new Uint8Array(d.inhalt), {
      headers: {
        ...kopf,
        "content-type": bild ? d.mime : "application/octet-stream",
        "content-disposition": `${bild ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.name)}`,
        "content-security-policy": "sandbox; default-src 'none'; img-src 'self'",
      },
    });
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return new Response("Nicht gefunden.", { status: 404, headers: kopf });
    throw fehler;
  }
}
