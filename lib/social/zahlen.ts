import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialBufferPost } from "@/lib/db/schema";
import { bufferClient, BufferFehler } from "@/lib/integrationen/buffer";

/** So weit zurück holt der Worker die Zahlen (Posts älter als 60 Tage ändern sich kaum noch) */
export const ZAHLEN_TAGE = 60;

/**
 * Worker: Aufrufe, Likes, Kommentare usw. aller veröffentlichten Buffer-Posts holen und speichern. Liest nur, sendet nie etwas.
 * Tut nichts ohne BUFFER_TOKEN und BUFFER_ORGANISATION. Ein Fehler (z. B. Buffer nicht erreichbar) lässt die gespeicherten Zahlen stehen.
 */
export async function socialZahlenAbgleichen(jetzt: Date = new Date()): Promise<{ posts: number; fehler: string | null }> {
  const client = bufferClient();
  if (!client.eingerichtet()) return { posts: 0, fehler: null };
  try {
    const seit = new Date(jetzt.getTime() - ZAHLEN_TAGE * 86_400_000);
    const liste = await client.gesendetePosts(seit);
    for (const p of liste) {
      const werte = { kanal: p.kanal, text: p.text, gesendetAm: p.gesendetAm, zahlenJson: p.zahlen ? JSON.stringify(p.zahlen) : null, zahlenStand: p.zahlenStand, abgeglichenAm: jetzt };
      await db().insert(socialBufferPost).values({ bufferId: p.bufferId, ...werte })
        .onConflictDoUpdate({ target: socialBufferPost.bufferId, set: { ...werte, zahlenJson: sql`coalesce(excluded.zahlen_json, ${socialBufferPost.zahlenJson})` } });
    }
    return { posts: liste.length, fehler: null };
  } catch (f) {
    if (!(f instanceof BufferFehler)) throw f;
    return { posts: 0, fehler: f.message };
  }
}
