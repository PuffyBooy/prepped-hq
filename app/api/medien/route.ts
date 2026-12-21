import { MAX_VIDEO_BYTES } from "@/lib/social-regeln";
import { dateiHochladen as markeHochladen } from "@/lib/marke/schreiben";
import { hatZweitenFaktor, KeinZugriffFehler, zfaPflichtAn } from "@/lib/rechte";
import { dateiHochladen as socialHochladen } from "@/lib/social/schreiben";
import { aktuellerZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store" };
const antwort = (daten: object, status: number) => Response.json(daten, { status, headers: kopf });

/**
 * Datei hochladen: POST /api/medien (multipart).
 * Größe: Videos im Marken-Ordner bis 300 MB, alles andere bis 50 MB (geprüft in lib/dateien-speicher.ts und lib/social/schreiben.ts).
 *  - art=social: zu einem Post (Felder postId, datei). Team (Recht „Social Media“ voll) und die externe Person mit Grafik-Auftrag.
 *  - art=marke: in den Marken-Ordner (Felder motiv, bildart, kanal, lizenz, datei). Die Datei wartet auf die Freigabe durch Alex.
 * Die Rechte prüft lib/social/schreiben.ts bzw. lib/marke/schreiben.ts, nicht diese Route.
 */
export async function POST(anfrage: Request) {
  const person = await aktuellerZugriff();
  if (!person) return antwort({ ok: false, fehler: "Nicht angemeldet." }, 401);
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(person)) return antwort({ ok: false, fehler: "Richte zuerst 2FA ein." }, 403);
  const laenge = Number(anfrage.headers.get("content-length") ?? 0);
  if (laenge > MAX_VIDEO_BYTES + 1024 * 1024) return antwort({ ok: false, fehler: "Die Datei ist größer als 300 MB." }, 413);
  let form: FormData;
  try {
    form = await anfrage.formData();
  } catch {
    return antwort({ ok: false, fehler: "Das Hochladen hat nicht geklappt." }, 400);
  }
  const datei = form.get("datei");
  const art = form.get("art");
  if (!(datei instanceof File)) return antwort({ ok: false, fehler: "Die Datei fehlt." }, 400);
  const roh = { name: datei.name, groesse: datei.size, bytes: new Uint8Array(await datei.arrayBuffer()) };
  const feld = (n: string) => String(form.get(n) ?? "");
  try {
    if (art === "social") {
      const postId = feld("postId");
      if (!/^[0-9a-f-]{36}$/.test(postId)) return antwort({ ok: false, fehler: "Der Post fehlt." }, 400);
      return antwort({ ok: true, ...(await socialHochladen(person, postId, roh)) }, 200);
    }
    if (art === "marke") {
      return antwort({ ok: true, ...(await markeHochladen(person, { motiv: feld("motiv"), art: feld("bildart"), kanal: feld("kanal"), lizenz: feld("lizenz"), stil: feld("stil"), thema: feld("thema"), stimme: feld("stimme"), skript: feld("skript") }, roh)) }, 200);
    }
    return antwort({ ok: false, fehler: "Unbekannter Bereich." }, 400);
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return antwort({ ok: false, fehler: fehler.message }, 403);
    if (fehler instanceof Eingabefehler) return antwort({ ok: false, fehler: fehler.message }, 400);
    throw fehler;
  }
}
