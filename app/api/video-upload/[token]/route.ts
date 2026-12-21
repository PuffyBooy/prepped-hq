import { angekuendigtZuGross } from "@/lib/ki/upload-regeln";
import { uploadEinloesen } from "@/lib/ki/upload";
import { KeinZugriffFehler } from "@/lib/rechte";
import { MAX_VIDEO_BYTES } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store" };
const antwort = (daten: object, status: number) => Response.json(daten, { status, headers: kopf });

/**
 * Einmaliger Hochlade-Link einer KI: PUT (oder POST) /api/video-upload/<token> mit dem Video als Rumpf (zum Beispiel `curl -X PUT --data-binary @video.mp4`).
 * Es gibt keine Anmeldung per Cookie: Der Link selbst ist das Recht dazu. Er gilt 30 Minuten und genau einmal; die Rechte der Person werden beim Hochladen
 * neu geprüft (lib/ki/upload.ts). Das Video wartet danach auf die Freigabe durch den Owner.
 */
async function annehmen(anfrage: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (angekuendigtZuGross(anfrage.headers.get("content-length"), MAX_VIDEO_BYTES)) return antwort({ ok: false, fehler: "Die Datei ist größer als 300 MB." }, 413);
  if (!anfrage.body) return antwort({ ok: false, fehler: "Es kam keine Datei an. Schicke das Video als Rumpf der Anfrage." }, 400);
  try {
    const { id } = await uploadEinloesen(token, anfrage.body);
    return antwort({ ok: true, id, hinweis: "Das Video liegt in der Videodatenbank und wartet auf die Freigabe durch den Owner." }, 200);
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return antwort({ ok: false, fehler: fehler.message }, 403);
    if (fehler instanceof Eingabefehler) return antwort({ ok: false, fehler: fehler.message }, 400);
    console.error("Video-Upload fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    return antwort({ ok: false, fehler: "Das Hochladen hat nicht geklappt." }, 500);
  }
}

export { annehmen as PUT, annehmen as POST };
