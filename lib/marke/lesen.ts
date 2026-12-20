import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { einstellung, konto, markeDatei, markeVorlage } from "@/lib/db/schema";
import type { MarkeDaten, MarkeDateiZeile, VorlageZeile } from "@/lib/marke-typen";
import { darf, KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { HASHTAG_SCHLUESSEL, HASHTAG_STANDARD, type Lizenz, type PostFormat } from "@/lib/social-regeln";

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
  const [d] = await db().select({ name: markeDatei.name, mime: markeDatei.mime, pfad: markeDatei.pfad }).from(markeDatei).where(and(eq(markeDatei.id, id), sichtbar(z)));
  if (!d) throw new KeinZugriffFehler(KEINE_DATEI);
  return d;
}
