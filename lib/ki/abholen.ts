import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { kiDownload } from "@/lib/db/schema";
import { videoDateiLesen } from "@/lib/marke/lesen";
import { KeinZugriffFehler, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { pauseLesen } from "./automatik";
import { neuesToken, tokenHash } from "./token";
import { ABHOLEN_MAX_OFFEN, ABHOL_TOKEN, abholAdresse, abholLaeuftAb } from "./upload-regeln";

export const ABHOL_LINK_UNGUELTIG = "Dieser Abhol-Link ist ungültig oder abgelaufen. Hole mit video_abholen einen neuen.";

const basisUrl = () => (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");

/** Einen Abhol-Link für ein Video ausstellen (Werkzeug `video_abholen`). Sehen darf die Person genau die Videos, die sie auch in der Videodatenbank sieht. */
export async function abholLinkAusstellen(z: Zugriff, videoId: string, jetzt: Date): Promise<{ url: string; bis: Date; name: string; mime: string; groesseMb: number }> {
  let d;
  try { d = await videoDateiLesen(z, videoId); } catch (f) { if (f instanceof KeinZugriffFehler) throw new Eingabefehler(f.message); throw f; }
  const [offen] = await db().select({ n: count() }).from(kiDownload).where(and(eq(kiDownload.kontoId, z.konto.id), gt(kiDownload.bis, jetzt)));
  if ((offen?.n ?? 0) >= ABHOLEN_MAX_OFFEN) throw new Eingabefehler(`Es sind schon ${ABHOLEN_MAX_OFFEN} Abhol-Links offen. Warte, bis welche ablaufen.`);
  const { token, hash } = neuesToken("abholen");
  const bis = abholLaeuftAb(jetzt);
  await db().insert(kiDownload).values({ tokenHash: hash, kontoId: z.konto.id, dateiId: videoId, bis });
  return { url: abholAdresse(basisUrl(), token), bis, name: d.name, mime: d.mime, groesseMb: Math.round((d.groesse / 1024 / 1024) * 10) / 10 };
}

/** Zu einem Abhol-Link die Datei finden. Die Rechte der Person gelten von jetzt, auch die Pause des Owners. Alles Falsche gibt dieselbe Meldung. */
export async function abholEinloesen(tokenRoh: string, jetzt: Date = new Date()): Promise<{ name: string; mime: string; pfad: string }> {
  if (!ABHOL_TOKEN.test(tokenRoh)) throw new KeinZugriffFehler(ABHOL_LINK_UNGUELTIG);
  const [l] = await db().select().from(kiDownload).where(and(eq(kiDownload.tokenHash, tokenHash(tokenRoh)), gt(kiDownload.bis, jetzt)));
  if (!l) throw new KeinZugriffFehler(ABHOL_LINK_UNGUELTIG);
  const z = await zugriffFuerKonto(l.kontoId, jetzt);
  if (!z || (await pauseLesen())) throw new KeinZugriffFehler(ABHOL_LINK_UNGUELTIG);
  try {
    return await videoDateiLesen(z, l.dateiId);
  } catch {
    throw new KeinZugriffFehler(ABHOL_LINK_UNGUELTIG);
  }
}
