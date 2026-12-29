import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, socialBufferPost } from "@/lib/db/schema";
import { bufferClient, BufferFehler } from "@/lib/integrationen/buffer";
import { ausgangYoutubeZahlen } from "./ausgang";

/** So weit zurück holt der Worker die Zahlen (Posts älter als 60 Tage ändern sich kaum noch) */
export const ZAHLEN_TAGE = 60;

/**
 * Worker: Aufrufe, Likes, Kommentare usw. aller veröffentlichten Buffer-Posts und der öffentlichen YouTube-Videos holen und speichern. Liest nur, sendet nie etwas.
 * Tut nichts ohne BUFFER_TOKEN und BUFFER_ORGANISATION (Buffer) bzw. ohne verbundenen YouTube-Kanal (YouTube). Ein Fehler (z. B. Buffer nicht erreichbar) lässt die gespeicherten Zahlen stehen.
 */
export async function socialZahlenAbgleichen(jetzt: Date = new Date()): Promise<{ posts: number; fehler: string | null }> {
  const seit = new Date(jetzt.getTime() - ZAHLEN_TAGE * 86_400_000);
  const fehler: string[] = [];
  let posts = 0;
  const client = bufferClient();
  /** Warum Buffer keine Zahlen liefert (null = alles in Ordnung); steht danach auf der Social-Seite */
  let bufferProblem: string | null = null;
  if (!client.eingerichtet()) {
    bufferProblem = "BUFFER_TOKEN fehlt in der .env am Server, darum kommen keine Zahlen von Instagram, TikTok und LinkedIn.";
  } else {
    try {
      const liste = await client.gesendetePosts(seit);
      for (const p of liste) {
        await speichern(p.bufferId, p.kanal, p.text, p.gesendetAm, p.zahlen ? JSON.stringify(p.zahlen) : null, p.zahlenStand, jetzt);
      }
      posts += liste.length;
    } catch (f) {
      if (!(f instanceof BufferFehler)) throw f;
      fehler.push(f.message);
      bufferProblem = f.message;
    }
  }
  await bufferStatusSpeichern(bufferProblem, jetzt);
  // YouTube direkt (ohne Buffer): Zahlen kommen von YouTube selbst, Kennung `yt:<Video-ID>` wie im Planer
  try {
    const videos = await ausgangYoutubeZahlen(seit);
    for (const v of videos) await speichern(`yt:${v.id}`, "youtube", v.titel, v.veroeffentlichtAm, JSON.stringify(v.zahlen), jetzt, jetzt);
    posts += videos.length;
  } catch (f) {
    if (!(f instanceof BufferFehler)) throw f;
    fehler.push(f.message);
  }
  return { posts, fehler: fehler.length ? fehler.join(" ") : null };
}

const STATUS_SCHLUESSEL = "social_zahlen_buffer";

/** Merkt sich das Ergebnis des letzten Buffer-Abgleichs, damit die Social-Seite einen Fehler zeigen kann statt still leer zu bleiben */
async function bufferStatusSpeichern(fehler: string | null, jetzt: Date): Promise<void> {
  const wert = { fehler, am: jetzt.toISOString() };
  await db().insert(einstellung).values({ schluessel: STATUS_SCHLUESSEL, wertJson: wert })
    .onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: wert, geaendertAm: jetzt } });
}

export async function bufferStatusLesen(): Promise<{ fehler: string | null; am: string } | null> {
  const [z] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, STATUS_SCHLUESSEL));
  const w = z?.w as { fehler?: unknown; am?: unknown } | undefined;
  if (!w || typeof w.am !== "string") return null;
  return { fehler: typeof w.fehler === "string" ? w.fehler : null, am: w.am };
}

async function speichern(bufferId: string, kanal: string, text: string, gesendetAm: Date, zahlenJson: string | null, zahlenStand: Date | null, jetzt: Date): Promise<void> {
  const werte = { kanal, text, gesendetAm, zahlenJson, zahlenStand, abgeglichenAm: jetzt };
  await db().insert(socialBufferPost).values({ bufferId, ...werte })
    .onConflictDoUpdate({ target: socialBufferPost.bufferId, set: { ...werte, zahlenJson: sql`coalesce(excluded.zahlen_json, ${socialBufferPost.zahlenJson})` } });
}
