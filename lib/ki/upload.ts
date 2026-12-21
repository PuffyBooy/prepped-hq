import "server-only";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { medienVideoStromSpeichern } from "@/lib/dateien-speicher";
import { db } from "@/lib/db";
import { kiUpload } from "@/lib/db/schema";
import { markeDateiEintragen } from "@/lib/marke/schreiben";
import { KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { MAX_VIDEO_BYTES } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { pauseLesen } from "./automatik";
import { neuesToken, tokenHash } from "./token";
import { UPLOAD_MAX_OFFEN, uploadAdresse, uploadLaeuftAb } from "./upload-regeln";

export const LINK_UNGUELTIG = "Dieser Hochlade-Link ist ungültig, abgelaufen oder schon benutzt. Hole mit video_hochladelink einen neuen.";

const basisUrl = () => (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");

/** Einen einmaligen Hochlade-Link für die Person ausstellen (die KI ruft das über `video_hochladelink` auf) */
export async function uploadLinkAusstellen(z: Zugriff, a: { motiv: string; thema?: string; stil?: string; stimme?: string; skript?: string }, jetzt: Date): Promise<{ url: string; bis: Date }> {
  pruefe(z, "marke", "schreiben");
  const [offen] = await db().select({ n: count() }).from(kiUpload).where(and(eq(kiUpload.kontoId, z.konto.id), isNull(kiUpload.benutztAm), gt(kiUpload.bis, jetzt)));
  if ((offen?.n ?? 0) >= UPLOAD_MAX_OFFEN) throw new Eingabefehler(`Es sind schon ${UPLOAD_MAX_OFFEN} Hochlade-Links offen. Benutze erst einen davon oder warte, bis sie ablaufen.`);
  const { token, hash } = neuesToken("upload");
  const bis = uploadLaeuftAb(jetzt);
  await db().insert(kiUpload).values({ tokenHash: hash, kontoId: z.konto.id, motiv: a.motiv, thema: a.thema ?? "", stil: a.stil ?? "", stimme: a.stimme ?? "", skript: a.skript ?? "", bis });
  return { url: uploadAdresse(basisUrl(), token), bis };
}

/**
 * Das Video zu einem Hochlade-Link entgegennehmen. Der Link wird zuerst verbraucht (einmalig, auch wenn der Upload scheitert), dann gelten
 * die Rechte der Person von jetzt (nicht von früher), die Pause des Owners und das Größenlimit. Das Video wartet auf die Freigabe wie jeder Upload.
 */
export async function uploadEinloesen(tokenRoh: string, strom: ReadableStream<Uint8Array>, jetzt: Date = new Date()): Promise<{ id: string }> {
  if (!/^hqu_[A-Za-z0-9_-]{20,80}$/.test(tokenRoh)) throw new KeinZugriffFehler(LINK_UNGUELTIG);
  const [u] = await db().update(kiUpload).set({ benutztAm: jetzt }).where(and(eq(kiUpload.tokenHash, tokenHash(tokenRoh)), isNull(kiUpload.benutztAm), gt(kiUpload.bis, jetzt))).returning();
  if (!u) throw new KeinZugriffFehler(LINK_UNGUELTIG);
  const z = await zugriffFuerKonto(u.kontoId, jetzt);
  if (!z) throw new KeinZugriffFehler(LINK_UNGUELTIG);
  if (await pauseLesen()) throw new Eingabefehler("Der Owner hat alle KI-Aktionen pausiert.");
  pruefe(z, "marke", "schreiben");
  const g = await medienVideoStromSpeichern(strom, MAX_VIDEO_BYTES);
  return markeDateiEintragen(z, { motiv: u.motiv, art: "video", kanal: "tiktok", lizenz: "eigen", thema: u.thema, stil: u.stil, stimme: u.stimme, skript: u.skript }, g, `${u.motiv.slice(0, 60)}.${g.mime === "video/webm" ? "webm" : "mp4"}`, g.groesse);
}
