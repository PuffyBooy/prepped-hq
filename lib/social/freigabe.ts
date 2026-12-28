import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialDatei, socialKanalPost, socialPost } from "@/lib/db/schema";
import { freigegebenerPostAusstellen, type FreigegebenerPost, type PostMedium } from "@/lib/integrationen/buffer";
import { freigabePruefsumme } from "@/lib/social-pruefsumme";
import { istKanal } from "@/lib/social-regeln";
import { medienLinkUrl, medienTokenMachen } from "@/lib/social/medien-link";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Das Nadelöhr vor Buffer: Nur wer hier durchkommt, bekommt einen `FreigegebenerPost` und darf an Buffer gehen.
 * Geprüft wird jedes Mal frisch aus der Datenbank (nie dem Browser glauben):
 *   1. Der Post hat den Status „freigegeben“ (nur der Owner setzt ihn, lib/social/schreiben.ts → `freigeben`).
 *   2. Es gibt eine Freigabe von einer Person und einen Zeitpunkt der Freigabe.
 *   3. Titel, Text, Hashtags, Zeit und Kanäle sind genau die, die freigegeben wurden (Fingerabdruck).
 *   4. Der Kanal gehört zum Post, und der Zeitpunkt liegt in der Zukunft.
 */
export async function freigegebenerPost(postId: string, kanal: string, jetzt: Date = new Date()): Promise<FreigegebenerPost> {
  const [p] = await db().select().from(socialPost).where(eq(socialPost.id, postId));
  if (!p) throw new Eingabefehler("Diesen Post gibt es nicht mehr.");
  if (p.status !== "freigegeben") throw new Eingabefehler("Dieser Post ist nicht freigegeben. Ohne Freigabe geht nichts an Buffer.");
  if (!p.freigabeVon || !p.freigabeAm || !p.freigabePruefsumme || !p.geplantFuer) throw new Eingabefehler("Für diesen Post fehlt die Freigabe.");
  const kanaele = await db().select({ kanal: socialKanalPost.kanal }).from(socialKanalPost).where(eq(socialKanalPost.postId, postId));
  const summe = freigabePruefsumme({ titel: p.titel, text: p.text, hashtags: p.hashtags, geplantFuer: p.geplantFuer, kanaele: kanaele.map((k) => k.kanal) });
  if (summe !== p.freigabePruefsumme) throw new Eingabefehler("Der Post wurde nach der Freigabe geändert. Er muss erneut freigegeben werden.");
  if (!istKanal(kanal) || !kanaele.some((k) => k.kanal === kanal)) throw new Eingabefehler("Dieser Kanal gehört nicht zum Post.");
  if (p.geplantFuer.getTime() <= jetzt.getTime()) throw new Eingabefehler("Der geplante Zeitpunkt liegt in der Vergangenheit. Lege einen neuen fest und gib den Post erneut frei.");
  return freigegebenerPostAusstellen({ postId: p.id, nummer: p.nummer, titel: p.titel, text: p.text, hashtags: p.hashtags, geplantFuer: p.geplantFuer, format: p.format, kanal, medien: await medienFuer(p.id, jetzt) });
}

/** Die Dateien des Posts mit kurzlebigen Links für Buffer (nur Bilder und Videos). Ohne Server-Geheimnis keine Dateien, dann scheitert die Übergabe laut statt still ohne Bild. */
async function medienFuer(postId: string, jetzt: Date): Promise<PostMedium[]> {
  const dateien = await db().select().from(socialDatei).where(eq(socialDatei.postId, postId)).orderBy(asc(socialDatei.erstelltAm), asc(socialDatei.id));
  if (dateien.length === 0) return [];
  const geheimnis = process.env.BETTER_AUTH_SECRET ?? "";
  const basis = (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
  return dateien.map((d) => {
    if (!d.mime.startsWith("image/") && !d.mime.startsWith("video/")) throw new Eingabefehler(`„${d.name}“ ist weder Bild noch Video und kann nicht an Buffer gehen. Lösche die Datei oder lade ein Bild oder Video hoch.`);
    return { url: medienLinkUrl(basis, medienTokenMachen(d.id, jetzt, geheimnis).token), name: d.name, mime: d.mime, pfad: d.pfad, art: d.mime.startsWith("video/") ? ("video" as const) : ("foto" as const) };
  });
}
