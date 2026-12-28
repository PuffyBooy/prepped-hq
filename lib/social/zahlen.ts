import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialBufferPost } from "@/lib/db/schema";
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
  if (client.eingerichtet()) {
    try {
      const liste = await client.gesendetePosts(seit);
      for (const p of liste) {
        await speichern(p.bufferId, p.kanal, p.text, p.gesendetAm, p.zahlen ? JSON.stringify(p.zahlen) : null, p.zahlenStand, jetzt);
      }
      posts += liste.length;
    } catch (f) {
      if (!(f instanceof BufferFehler)) throw f;
      fehler.push(f.message);
    }
  }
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

async function speichern(bufferId: string, kanal: string, text: string, gesendetAm: Date, zahlenJson: string | null, zahlenStand: Date | null, jetzt: Date): Promise<void> {
  const werte = { kanal, text, gesendetAm, zahlenJson, zahlenStand, abgeglichenAm: jetzt };
  await db().insert(socialBufferPost).values({ bufferId, ...werte })
    .onConflictDoUpdate({ target: socialBufferPost.bufferId, set: { ...werte, zahlenJson: sql`coalesce(excluded.zahlen_json, ${socialBufferPost.zahlenJson})` } });
}
