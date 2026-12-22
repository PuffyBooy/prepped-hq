import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialDatei, socialPost } from "@/lib/db/schema";
import { medienOeffnen } from "@/lib/dateien-speicher";
import { rangeLesen } from "@/lib/range";
import { medienTokenPruefen } from "@/lib/social/medien-link";

export const dynamic = "force-dynamic";

const kopf = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const nichts = () => new Response("Nicht gefunden.", { status: 404, headers: kopf });

/**
 * Kurzlebiger Link für Buffer: GET (oder HEAD) /api/social-medien/<token> liefert genau EINE Datei eines freigegebenen Social-Posts (Range möglich).
 * Keine Anmeldung per Cookie: Der signierte Link ist das Recht dazu, er gilt 30 Minuten. Nur solange der Post „freigegeben“ ist; ein falscher oder
 * abgelaufener Link und eine fehlende Datei sehen gleich aus (404).
 */
async function liefern(anfrage: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dateiId = medienTokenPruefen(token, new Date(), process.env.BETTER_AUTH_SECRET ?? "");
  if (!dateiId) return nichts();
  try {
    const [d] = await db().select({ pfad: socialDatei.pfad, mime: socialDatei.mime, name: socialDatei.name, status: socialPost.status }).from(socialDatei).innerJoin(socialPost, eq(socialPost.id, socialDatei.postId)).where(eq(socialDatei.id, dateiId));
    if (!d || d.status !== "freigegeben") return nichts();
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
    console.error("Social-Medien-Link fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    return nichts();
  }
}

export { liefern as GET, liefern as HEAD };
