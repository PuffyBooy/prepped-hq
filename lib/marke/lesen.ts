import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { einstellung, konto, markeDatei, markeVorlage } from "@/lib/db/schema";
import type { MarkeDaten, MarkeDateiZeile, VorlageZeile } from "@/lib/marke-typen";
import { darf, KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { HASHTAG_SCHLUESSEL, HASHTAG_STANDARD, istVideoStatus, videoUnbeschrieben, type Lizenz, type PostFormat } from "@/lib/social-regeln";

/**
 * Marken-Ordner lesen. Recht „Marken-Ordner“ (lesen). Externe sehen nur freigegebene Dateien, die nicht „nur intern“ sind,
 * und ihre eigenen Uploads. Die Marken-Regeln (Logo, Farben, Schrift, Ton) sind feste Texte in lib/social-regeln.ts.
 */

export const KEINE_DATEI = "Diese Datei gibt es nicht, oder du hast keinen Zugriff darauf.";

/** SQL-Bedingung „diese Person darf die Datei sehen“ */
const sichtbar = (z: Zugriff) =>
  istExtern(z) ? or(and(eq(markeDatei.freigabe, "freigegeben"), sql`${markeDatei.lizenz} <> 'nur_intern'`), eq(markeDatei.hochgeladenVon, z.konto.id)) : sql`true`;

export async function markeSeite(z: Zugriff): Promise<MarkeDaten> {
  pruefe(z, "marke", "lesen");
  const extern = istExtern(z);
  const zeilen = await db()
    .select({ d: markeDatei, von: konto.name })
    .from(markeDatei).leftJoin(konto, eq(konto.id, markeDatei.hochgeladenVon))
    .where(sichtbar(z)).orderBy(desc(markeDatei.erstelltAm));
  const dateien: MarkeDateiZeile[] = zeilen.map(({ d, von }) => ({
    id: d.id, motiv: d.motiv, name: d.name, art: d.art === "video" ? "video" : "foto", kanal: d.kanal, lizenz: d.lizenz as Lizenz,
    freigabe: d.freigabe === "freigegeben" ? "freigegeben" : "wartet", von, vonMir: d.hochgeladenVon === z.konto.id,
    erstelltAm: d.erstelltAm.toISOString(), mime: d.mime, groesse: d.groesse,
    stil: d.stil, thema: d.thema, stimme: d.stimme, skript: d.skript, videoStatus: istVideoStatus(d.videoStatus) ? d.videoStatus : "bereit", verwendetAm: d.verwendetAm ? d.verwendetAm.toISOString() : null, dateiGeloescht: d.dateiGeloeschtAm !== null,
  }));
  const vorlagen: VorlageZeile[] = (await db().select().from(markeVorlage).orderBy(asc(markeVorlage.reihenfolge), asc(markeVorlage.name))).map((v) => ({
    id: v.id, name: v.name, format: v.format, hinweis: v.hinweis, link: v.link, postFormat: v.postFormat as PostFormat,
  }));
  const [h] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, HASHTAG_SCHLUESSEL));
  const wartend = dateien.filter((d) => d.freigabe === "wartet").length;
  const satz = extern
    ? "Logo, Farben, Schrift und Ton von Prepped. Lade Entwürfe hoch, Alex gibt sie frei."
    : wartend === 0 ? "Alles freigegeben. Logo, Farben, Schrift und Ton an einem Ort." : `${wartend} ${wartend === 1 ? "Datei wartet" : "Dateien warten"} auf Freigabe durch Alex.`;
  return {
    satz, dateien, vorlagen: extern ? [] : vorlagen, hashtags: typeof h?.w === "string" ? h.w : HASHTAG_STANDARD,
    darfSchreiben: darf(z, "marke", "schreiben") && !extern, darfFreigeben: z.istOwner && !extern, extern,
    darfWissen: darf(z, "wissen", "lesen"), darfSocial: darf(z, "social", "schreiben") && !extern,
  };
}

/** Datei zum Ausliefern: nur, wer sie sehen darf */
export async function markeDateiLesen(z: Zugriff, id: string): Promise<{ name: string; mime: string; pfad: string }> {
  pruefe(z, "marke", "lesen");
  const [d] = await db().select({ name: markeDatei.name, mime: markeDatei.mime, pfad: markeDatei.pfad, weg: markeDatei.dateiGeloeschtAm }).from(markeDatei).where(and(eq(markeDatei.id, id), sichtbar(z)));
  if (!d || d.weg) throw new KeinZugriffFehler(KEINE_DATEI);
  return { name: d.name, mime: d.mime, pfad: d.pfad };
}

/** Video zum Ausliefern über einen Abhol-Link: gleiche Sichtbarkeit wie `videosSuchen` (Social lesen oder Marken-Ordner lesen), nur Videos */
export async function videoDateiLesen(z: Zugriff, id: string): Promise<{ name: string; mime: string; pfad: string; groesse: number }> {
  if (!darf(z, "social", "lesen")) pruefe(z, "marke", "lesen");
  const [d] = await db().select({ name: markeDatei.name, mime: markeDatei.mime, pfad: markeDatei.pfad, groesse: markeDatei.groesse, art: markeDatei.art, weg: markeDatei.dateiGeloeschtAm }).from(markeDatei).where(and(eq(markeDatei.id, id), sichtbar(z)));
  if (!d || d.art !== "video" || d.weg) throw new KeinZugriffFehler(KEINE_DATEI);
  return { name: d.name, mime: d.mime, pfad: d.pfad, groesse: d.groesse };
}

export type VideoSuche = { suche?: string; status?: "bereit" | "verwendet" | "archiv"; nurUnbeschrieben?: boolean; stil?: string; limit?: number };
export type VideoZeile = {
  id: string; motiv: string; thema: string; stil: string; stimme: string; skript: string; status: string; freigabe: string;
  hochgeladenVon: string | null; erstelltAm: string; verwendetAm: string | null; groesseMb: number; unbeschrieben: boolean; pfad: string; dateiNochDa: boolean;
};

/** Videodatenbank durchsuchen (für den Connector und die Videos-Seite). Sichtbar ist, was die Person im Marken-Ordner sehen darf. */
export async function videosSuchen(z: Zugriff, f: VideoSuche = {}): Promise<VideoZeile[]> {
  // Die Videodatenbank gehört zum Social-Arbeitsablauf: Wer Social Media lesen darf, darf sie durchsuchen (die KI hat „Marken-Ordner“ als eigenen Bereich nicht)
  if (!darf(z, "social", "lesen")) pruefe(z, "marke", "lesen");
  const zeilen = await db()
    .select({ d: markeDatei, von: konto.name })
    .from(markeDatei).leftJoin(konto, eq(konto.id, markeDatei.hochgeladenVon))
    .where(and(eq(markeDatei.art, "video"), sichtbar(z))).orderBy(desc(markeDatei.erstelltAm));
  const q = (f.suche ?? "").trim().toLowerCase();
  const l: VideoZeile[] = [];
  for (const { d, von } of zeilen) {
    const unbeschrieben = videoUnbeschrieben(d);
    if (f.status && d.videoStatus !== f.status) continue;
    if (f.nurUnbeschrieben && !unbeschrieben) continue;
    if (f.stil && d.stil.trim().toLowerCase() !== f.stil.trim().toLowerCase()) continue;
    if (q && !`${d.motiv} ${d.thema} ${d.stil} ${d.stimme} ${d.skript}`.toLowerCase().includes(q)) continue;
    l.push({
      id: d.id, motiv: d.motiv, thema: d.thema, stil: d.stil, stimme: d.stimme, skript: d.skript, status: d.videoStatus, freigabe: d.freigabe,
      hochgeladenVon: von, erstelltAm: d.erstelltAm.toISOString(), verwendetAm: d.verwendetAm ? d.verwendetAm.toISOString() : null,
      groesseMb: Math.round((d.groesse / 1024 / 1024) * 10) / 10, unbeschrieben, pfad: `/api/medien/marke/${d.id}`, dateiNochDa: d.dateiGeloeschtAm === null,
    });
    if (l.length >= (f.limit ?? 50)) break;
  }
  return l;
}

/** Ein Video der Videodatenbank, um es an einen Social-Post zu hängen: sichtbar wie in der Videosuche (Social-Lesen reicht), Datei muss noch da sein */
export async function videoFuerPost(z: Zugriff, id: string): Promise<{ name: string; mime: string; pfad: string; groesse: number }> {
  if (!darf(z, "social", "lesen")) pruefe(z, "marke", "lesen");
  const [d] = await db().select({ name: markeDatei.name, mime: markeDatei.mime, pfad: markeDatei.pfad, groesse: markeDatei.groesse, weg: markeDatei.dateiGeloeschtAm }).from(markeDatei).where(and(eq(markeDatei.id, id), eq(markeDatei.art, "video"), sichtbar(z)));
  if (!d || d.weg) throw new KeinZugriffFehler(KEINE_DATEI);
  return { name: d.name, mime: d.mime, pfad: d.pfad, groesse: d.groesse };
}
