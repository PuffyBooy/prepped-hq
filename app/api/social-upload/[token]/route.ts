import { pauseLesen } from "@/lib/ki/automatik";
import { KeinZugriffFehler, zugriffFuerKonto } from "@/lib/rechte";
import { dateiHochladen } from "@/lib/social/schreiben";
import { uploadTokenPruefen } from "@/lib/social/medien-link";
import { MAX_DATEI_BYTES } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store" };
const antwort = (daten: object, status: number) => Response.json(daten, { status, headers: kopf });

/**
 * Hochlade-Link einer KI für einen Social-Post: PUT (oder POST) /api/social-upload/<token>?name=bild1.png mit dem Bild als Rumpf
 * (zum Beispiel `curl -X PUT --data-binary @bild1.png "<link>?name=bild1.png"`). Der signierte Link ist das Recht dazu, er gilt 30 Minuten und darf für
 * mehrere Bilder desselben Posts benutzt werden. Die Rechte der Person, die Pause des Owners und der Zustand des Posts werden bei jedem Hochladen neu
 * geprüft (lib/social/schreiben.ts → dateiHochladen). Dateien bis 50 MB; größere Videos kommen aus der Videodatenbank (social_datei_aus_video).
 */
async function annehmen(anfrage: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = uploadTokenPruefen(token, new Date(), process.env.BETTER_AUTH_SECRET ?? "");
  if (!t) return antwort({ ok: false, fehler: "Dieser Hochlade-Link ist ungültig oder abgelaufen. Hole mit social_bild_hochladelink einen neuen." }, 403);
  const laenge = Number(anfrage.headers.get("content-length"));
  if (Number.isFinite(laenge) && laenge > MAX_DATEI_BYTES) return antwort({ ok: false, fehler: "Die Datei ist größer als 50 MB." }, 413);
  try {
    const name = (new URL(anfrage.url).searchParams.get("name") ?? "bild").slice(0, 120);
    const z = await zugriffFuerKonto(t.kontoId, new Date());
    if (!z) throw new KeinZugriffFehler("Dieser Hochlade-Link ist ungültig oder abgelaufen.");
    if (await pauseLesen()) throw new Eingabefehler("Der Owner hat alle KI-Aktionen pausiert.");
    const bytes = new Uint8Array(await anfrage.arrayBuffer());
    const d = await dateiHochladen(z, t.postId, { name, groesse: bytes.length, bytes });
    return antwort({ ok: true, id: d.id, name: d.name, hinweis: "Die Datei hängt am Post. Mit social_lesen siehst du die Dateien." }, 200);
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return antwort({ ok: false, fehler: fehler.message }, 403);
    if (fehler instanceof Eingabefehler) return antwort({ ok: false, fehler: fehler.message }, 400);
    console.error("Social-Upload fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    return antwort({ ok: false, fehler: "Das Hochladen hat nicht geklappt." }, 500);
  }
}

export { annehmen as PUT, annehmen as POST };
