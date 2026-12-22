import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { medienOeffnen } from "@/lib/dateien-speicher";
import { abholEinloesen } from "@/lib/ki/abholen";
import { rangeLesen } from "@/lib/range";
import { KeinZugriffFehler } from "@/lib/rechte";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

/**
 * Abhol-Link einer KI: GET (oder HEAD) /api/video-abholen/<token> liefert genau EIN Video aus der Videodatenbank, in Stücken (Range), damit Buffer,
 * curl und Browser es holen können. Keine Anmeldung per Cookie: Der Link selbst ist das Recht dazu. Er gilt 60 Minuten und mehrfach; die Rechte der
 * Person und die Pause des Owners werden bei jedem Abruf neu geprüft (lib/ki/abholen.ts). Ein falscher Link und eine fehlende Datei sehen gleich aus (404).
 */
async function liefern(anfrage: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const d = await abholEinloesen(token);
    const { abs, groesse } = await medienOeffnen(d.pfad);
    const r = rangeLesen(anfrage.headers.get("range"), groesse);
    if (r === "ungueltig") return new Response(null, { status: 416, headers: { ...kopf, "content-range": `bytes */${groesse}` } });
    const von = r?.von ?? 0, bis = r?.bis ?? groesse - 1;
    const strom = anfrage.method === "HEAD" ? null : (Readable.toWeb(createReadStream(abs, { start: von, end: bis })) as ReadableStream);
    return new Response(strom, {
      status: r ? 206 : 200,
      headers: {
        ...kopf, "accept-ranges": "bytes", "content-length": String(bis - von + 1), ...(r ? { "content-range": `bytes ${von}-${bis}/${groesse}` } : {}),
        "content-type": d.mime, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`,
        "content-security-policy": "sandbox; default-src 'none'",
      },
    });
  } catch (fehler) {
    if (!(fehler instanceof KeinZugriffFehler)) console.error("Video-Abholen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    return new Response("Nicht gefunden.", { status: 404, headers: kopf });
  }
}

export { liefern as GET, liefern as HEAD };
