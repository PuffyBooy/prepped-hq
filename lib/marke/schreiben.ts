import "server-only";
import { eq, sql } from "drizzle-orm";
import { dateinameBereinigen } from "@/lib/chat-regeln";
import { medienLoeschen, medienSpeichern, NUR_BILD_VIDEO } from "@/lib/dateien-speicher";
import { db } from "@/lib/db";
import { einstellung, markeDatei, markeVorlage } from "@/lib/db/schema";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { hashtagsEingabe, idEingabe, markeHochladenEingabe, videoBeschreibenEingabe, vorlageAendernEingabe, vorlageEingabe } from "@/lib/social-schemas";
import { hashtagsBereinigen, HASHTAG_SCHLUESSEL, vorlagenLinkOk } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { nurOwnerFreigabePruefen, schreibenPruefen } from "@/lib/social/zugriff";
import { KEINE_DATEI } from "./lesen";
import { istExtern } from "@/lib/chat/zugriff";

/**
 * Marken-Ordner schreiben. Hochladen darf, wer das Recht „Marken-Ordner“ (voll) hat, auch die externe Grafik (Sarah): Eine neue
 * Datei wartet immer auf die Freigabe durch den Owner und ist bis dahin für andere Externe unsichtbar. Freigeben nur Owner.
 * Löschen, Vorlagen und Hashtags: nur Team (voll), nie extern.
 */

const lesen = <T>(schema: { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};

export async function dateiHochladen(z: Zugriff, roh: unknown, datei: { name: string; groesse: number; bytes: Uint8Array }): Promise<{ id: string }> {
  pruefe(z, "marke", "schreiben");
  const e = lesen(markeHochladenEingabe, roh);
  const g = await medienSpeichern("marke", datei);
  // Foto oder Video muss zum erkannten Inhalt passen (nicht dem Namen oder der Angabe glauben)
  if (g.art !== e.art) {
    await medienLoeschen([g.pfad]);
    throw new Eingabefehler(e.art === "foto" ? `Das ist kein Foto. ${NUR_BILD_VIDEO}` : "Das ist kein Video (MP4 oder WebM).");
  }
  return markeDateiEintragen(z, e, g, dateinameBereinigen(datei.name), datei.groesse);
}

/** Zeile im Marken-Ordner anlegen (wartet auf die Freigabe), protokollieren und den Owner benachrichtigen. Gemeinsam für Formular und KI-Upload-Link. */
export async function markeDateiEintragen(z: Zugriff, e: { motiv: string; art: "foto" | "video"; kanal: string; lizenz: string; stil?: string; thema?: string; stimme?: string; skript?: string }, g: { pfad: string; mime: string }, name: string, groesse: number): Promise<{ id: string }> {
  const [neu] = await db().insert(markeDatei).values({
    motiv: e.motiv, name, art: e.art, kanal: e.kanal, lizenz: e.lizenz, freigabe: "wartet",
    mime: g.mime, groesse, pfad: g.pfad, hochgeladenVon: z.konto.id,
    ...(e.art === "video" ? { stil: e.stil ?? "", thema: e.thema ?? "", stimme: e.stimme ?? "", skript: e.skript ?? "" } : {}),
  }).returning({ id: markeDatei.id });
  if (!neu) throw new Error("Datei wurde nicht gespeichert.");
  await protokolliere(z.akteur, "Marken-Datei hochgeladen (wartet auf Freigabe)", e.motiv, "marke");
  if (!z.istOwner) {
    const owner = await db().execute<{ id: string }>(sql`select k.id from konto k join rolle r on r.id = k.rolle_id where r.schluessel = 'owner' and k.status = 'aktiv'`);
    for (const o of [...owner]) await benachrichtige(o.id, { art: "marke", text: `${z.konto.name} hat „${e.motiv}“ in den Marken-Ordner geladen. Wartet auf Freigabe.`, link: "/marke" });
  }
  return neu;
}

export type VideoVorher = { motiv: string; stil: string; thema: string; stimme: string; skript: string; videoStatus: string; verwendetAm: string | null };

/**
 * Videodatenbank: Stil, Thema, Stimme, Skript und Stand eines Videos setzen (nur angegebene Felder). Wer das Recht „Marken-Ordner“ (voll)
 * hat und nicht extern ist, darf jedes Video beschreiben; Externe nur ihre eigenen Uploads. Gibt die alten Werte zurück (für „Rückgängig“).
 */
export async function videoBeschreiben(z: Zugriff, roh: unknown): Promise<{ id: string; vorher: VideoVorher }> {
  pruefe(z, "marke", "schreiben");
  const e = lesen(videoBeschreibenEingabe, roh);
  const [d] = await db().select().from(markeDatei).where(eq(markeDatei.id, e.id));
  if (!d || d.art !== "video") throw new Eingabefehler("Dieses Video gibt es nicht.");
  if (istExtern(z) && d.hochgeladenVon !== z.konto.id) throw new KeinZugriffFehler(KEINE_DATEI);
  const neu: Partial<typeof markeDatei.$inferInsert> = {};
  if (e.motiv !== undefined) neu.motiv = e.motiv;
  if (e.stil !== undefined) neu.stil = e.stil;
  if (e.thema !== undefined) neu.thema = e.thema;
  if (e.stimme !== undefined) neu.stimme = e.stimme;
  if (e.skript !== undefined) neu.skript = e.skript;
  if (e.status !== undefined) {
    if (istExtern(z)) throw new KeinZugriffFehler("Den Stand „schon gepostet“ setzen nur Teammitglieder.");
    neu.videoStatus = e.status;
    neu.verwendetAm = e.status === "verwendet" ? new Date() : null;
  }
  if (Object.keys(neu).length === 0) throw new Eingabefehler("Es wurde kein Feld zum Ändern angegeben.");
  const vorher: VideoVorher = { motiv: d.motiv, stil: d.stil, thema: d.thema, stimme: d.stimme, skript: d.skript, videoStatus: d.videoStatus, verwendetAm: d.verwendetAm ? d.verwendetAm.toISOString() : null };
  await db().update(markeDatei).set(neu).where(eq(markeDatei.id, e.id));
  await protokolliere(z.akteur, "Video beschrieben (Videodatenbank)", (e.motiv ?? d.motiv).slice(0, 160), "marke");
  return { id: e.id, vorher };
}

/** Ein Schritt zurück: alte Werte wiederherstellen (für „Rückgängig“ der KI-Aktion) */
export async function videoWiederherstellen(z: Zugriff, id: string, v: VideoVorher): Promise<void> {
  pruefe(z, "marke", "schreiben");
  const [d] = await db().select({ id: markeDatei.id }).from(markeDatei).where(eq(markeDatei.id, id));
  if (!d) throw new Eingabefehler("Dieses Video gibt es nicht mehr.");
  await db().update(markeDatei).set({ motiv: v.motiv, stil: v.stil, thema: v.thema, stimme: v.stimme, skript: v.skript, videoStatus: v.videoStatus, verwendetAm: v.verwendetAm ? new Date(v.verwendetAm) : null }).where(eq(markeDatei.id, id));
}

export async function dateiFreigeben(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "marke", "schreiben");
  nurOwnerFreigabePruefen(z);
  const { id } = lesen(idEingabe, roh);
  const [d] = await db().select().from(markeDatei).where(eq(markeDatei.id, id));
  if (!d) throw new Eingabefehler(KEINE_DATEI);
  if (d.freigabe === "freigegeben") return;
  await db().update(markeDatei).set({ freigabe: "freigegeben", freigegebenVon: z.konto.id }).where(eq(markeDatei.id, id));
  await protokolliere(z.akteur, "Marken-Datei freigegeben", d.motiv, "marke");
}

export async function dateiLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z, "marke");
  const { id } = lesen(idEingabe, roh);
  const [d] = await db().select().from(markeDatei).where(eq(markeDatei.id, id));
  if (!d) throw new Eingabefehler(KEINE_DATEI);
  await db().delete(markeDatei).where(eq(markeDatei.id, id));
  await medienLoeschen([d.pfad]);
  await protokolliere(z.akteur, "Marken-Datei gelöscht", d.motiv, "marke");
}

function linkPruefen(link: string): string {
  const l = link.trim();
  if (!vorlagenLinkOk(l)) throw new Eingabefehler("Der Link muss mit https:// beginnen (zum Beispiel ein Canva- oder Figma-Link).");
  return l;
}

export async function vorlageAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  schreibenPruefen(z, "marke");
  const e = lesen(vorlageEingabe, roh);
  const [v] = await db().insert(markeVorlage).values({ name: e.name, format: e.format ?? "", hinweis: e.hinweis ?? "", link: linkPruefen(e.link), postFormat: e.postFormat ?? "reel" }).returning({ id: markeVorlage.id });
  if (!v) throw new Error("Vorlage wurde nicht angelegt.");
  await protokolliere(z.akteur, "Marken-Vorlage angelegt", e.name, "marke");
  return v;
}

export async function vorlageAendern(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z, "marke");
  const { id, ...f } = lesen(vorlageAendernEingabe, roh);
  const [alt] = await db().select().from(markeVorlage).where(eq(markeVorlage.id, id));
  if (!alt) throw new Eingabefehler("Diese Vorlage gibt es nicht mehr.");
  await db().update(markeVorlage).set({
    ...(f.name !== undefined ? { name: f.name } : {}), ...(f.format !== undefined ? { format: f.format } : {}), ...(f.hinweis !== undefined ? { hinweis: f.hinweis } : {}),
    ...(f.link !== undefined ? { link: linkPruefen(f.link) } : {}), ...(f.postFormat !== undefined ? { postFormat: f.postFormat } : {}),
  }).where(eq(markeVorlage.id, id));
  await protokolliere(z.akteur, "Marken-Vorlage geändert", alt.name, "marke");
}

export async function vorlageLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z, "marke");
  const { id } = lesen(idEingabe, roh);
  const [alt] = await db().select().from(markeVorlage).where(eq(markeVorlage.id, id));
  if (!alt) return;
  await db().delete(markeVorlage).where(eq(markeVorlage.id, id));
  await protokolliere(z.akteur, "Marken-Vorlage gelöscht", alt.name, "marke");
}

export async function hashtagsSetzen(z: Zugriff, roh: unknown): Promise<{ hashtags: string }> {
  schreibenPruefen(z, "marke");
  const e = lesen(hashtagsEingabe, roh);
  const h = hashtagsBereinigen(e.hashtags);
  await db().insert(einstellung).values({ schluessel: HASHTAG_SCHLUESSEL, wertJson: h }).onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: h, geaendertAm: new Date() } });
  await protokolliere(z.akteur, "Standard-Hashtags geändert", h || "(leer)", "marke");
  return { hashtags: h };
}

