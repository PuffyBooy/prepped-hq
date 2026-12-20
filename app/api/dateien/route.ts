import { hochladen } from "@/lib/chat/dateien";
import { hatZweitenFaktor, KeinZugriffFehler, zfaPflichtAn } from "@/lib/rechte";
import { aktuellerZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";
import { MAX_DATEI_BYTES } from "@/lib/chat-regeln";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store" };
const antwort = (daten: object, status: number) => Response.json(daten, { status, headers: kopf });

/** Datei in einen Chat-Kanal hochladen: POST /api/dateien (multipart: kanalId, datei). Rechte prüft lib/chat/dateien.ts. */
export async function POST(anfrage: Request) {
  const person = await aktuellerZugriff();
  if (!person) return antwort({ ok: false, fehler: "Nicht angemeldet." }, 401);
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(person)) return antwort({ ok: false, fehler: "Richte zuerst 2FA ein." }, 403);
  // Grobe Größenbremse vor dem Einlesen (der Rand ist etwas größer als die Datei selbst)
  const laenge = Number(anfrage.headers.get("content-length") ?? 0);
  if (laenge > MAX_DATEI_BYTES + 1024 * 1024) return antwort({ ok: false, fehler: "Die Datei ist größer als 50 MB." }, 413);
  let form: FormData;
  try {
    form = await anfrage.formData();
  } catch {
    return antwort({ ok: false, fehler: "Das Hochladen hat nicht geklappt." }, 400);
  }
  const kanalId = form.get("kanalId");
  const datei = form.get("datei");
  if (typeof kanalId !== "string" || !/^[0-9a-f-]{36}$/.test(kanalId) || !(datei instanceof File)) {
    return antwort({ ok: false, fehler: "Kanal oder Datei fehlt." }, 400);
  }
  try {
    const neu = await hochladen(person, kanalId, { name: datei.name, groesse: datei.size, bytes: new Uint8Array(await datei.arrayBuffer()) });
    return antwort({ ok: true, ...neu }, 200);
  } catch (fehler) {
    if (fehler instanceof KeinZugriffFehler) return antwort({ ok: false, fehler: fehler.message }, 403);
    if (fehler instanceof Eingabefehler) return antwort({ ok: false, fehler: fehler.message }, 400);
    throw fehler;
  }
}
