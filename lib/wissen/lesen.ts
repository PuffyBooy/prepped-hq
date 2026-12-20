import "server-only";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, wissenFavorit, wissenKommentar, wissenSeite, wissenVersion } from "@/lib/db/schema";
import { likeMuster } from "@/lib/suche-regeln";
import { darf, KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import type { SeitenDetail, SeitenEintrag, WissenDaten } from "@/lib/wissen-typen";
import { istSichtbarkeit, markdownBloecke, seiteAenderbar, verknuepfungen } from "@/lib/wissen-regeln";
import { KEINE_SEITE, leserVon, sichtbarFuer } from "./zugriff";

/** Wissen lesen. Recht „Wissen“ (lesen); jede Abfrage enthält die Sichtbarkeit (siehe zugriff.ts). */

const eintrag = (s: { id: string; titel: string; pfad: string; bereich: string; sichtbarFuer: string }, fav: Set<string>): SeitenEintrag => ({
  id: s.id, titel: s.titel, pfad: s.pfad, bereich: s.bereich, sicht: istSichtbarkeit(s.sichtbarFuer) ? s.sichtbarFuer : "alle", favorit: fav.has(s.id),
});

export async function wissenSeiteLesen(z: Zugriff, opt: { seite?: string | null; suche?: string | null } = {}): Promise<WissenDaten> {
  pruefe(z, "wissen", "lesen");
  const l = leserVon(z);
  const sichtbar = sichtbarFuer(z);
  const favoriten = new Set((await db().select({ s: wissenFavorit.seiteId }).from(wissenFavorit).where(eq(wissenFavorit.kontoId, z.konto.id))).map((f) => f.s));
  const alle = await db()
    .select({ id: wissenSeite.id, titel: wissenSeite.titel, pfad: wissenSeite.pfad, bereich: wissenSeite.bereich, sichtbarFuer: wissenSeite.sichtbarFuer })
    .from(wissenSeite).where(sichtbar).orderBy(asc(wissenSeite.bereich), asc(wissenSeite.titel));
  const seiten = alle.map((s) => eintrag(s, favoriten));

  const q = (opt.suche ?? "").trim().slice(0, 80);
  let treffer: SeitenEintrag[] = [];
  if (q) {
    const rows = await db()
      .select({ id: wissenSeite.id, titel: wissenSeite.titel, pfad: wissenSeite.pfad, bereich: wissenSeite.bereich, sichtbarFuer: wissenSeite.sichtbarFuer })
      .from(wissenSeite)
      .where(and(sichtbar, or(ilike(wissenSeite.titel, likeMuster(q)), sql`${wissenSeite.suchtext} @@ plainto_tsquery('german', ${q})`)))
      .orderBy(asc(wissenSeite.titel)).limit(30);
    treffer = rows.map((s) => eintrag(s, favoriten));
  }

  let aktiv: SeitenDetail | null = null;
  const wunsch = opt.seite?.trim();
  if (wunsch) {
    const [s] = await db().select().from(wissenSeite).where(and(sichtbar, /^[0-9a-f-]{36}$/.test(wunsch) ? eq(wissenSeite.id, wunsch) : eq(wissenSeite.pfad, wunsch)));
    if (s) aktiv = await detail(z, s, seiten);
  }
  return {
    seiten, aktiv, suche: q, treffer,
    darfSchreiben: darf(z, "wissen", "schreiben") && !l.extern,
    darfSichtbarkeit: l.owner || l.admin,
    satz: `${seiten.length} ${seiten.length === 1 ? "Seite" : "Seiten"}, geordnet nach Bereichen. Alles, was das Team wissen muss, an einem Ort.`,
  };
}

async function detail(z: Zugriff, s: typeof wissenSeite.$inferSelect, sichtbareSeiten: SeitenEintrag[]): Promise<SeitenDetail> {
  const l = leserVon(z);
  const namen = new Map((await db().select({ id: konto.id, name: konto.name }).from(konto)).map((k) => [k.id, k.name]));
  const versionen = await db().select({ nr: wissenVersion.nr, autorId: wissenVersion.autorId, zeit: wissenVersion.zeit, hinweis: wissenVersion.hinweis }).from(wissenVersion).where(eq(wissenVersion.seiteId, s.id)).orderBy(desc(wissenVersion.nr));
  const kommentare = await db().select().from(wissenKommentar).where(eq(wissenKommentar.seiteId, s.id)).orderBy(asc(wissenKommentar.zeit));
  const aufloesung: SeitenDetail["aufloesung"] = {};
  for (const t of verknuepfungen(s.inhaltMd)) {
    const ziel = sichtbareSeiten.find((x) => x.titel.toLowerCase() === t.toLowerCase());
    if (ziel) aufloesung[t.toLowerCase()] = { id: ziel.id, titel: ziel.titel, pfad: ziel.pfad };
  }
  // Rückverweise: sichtbare Seiten, die den Titel dieser Seite verlinken
  const rueck = await db()
    .select({ id: wissenSeite.id, titel: wissenSeite.titel, pfad: wissenSeite.pfad })
    .from(wissenSeite)
    .where(and(sichtbarFuer(z), sql`${wissenSeite.id} <> ${s.id}`, sql`lower(${wissenSeite.inhaltMd}) like ${"%[[" + s.titel.toLowerCase().replace(/[\\%_]/g, "\\$&") + "]]%"}`))
    .orderBy(asc(wissenSeite.titel));
  return {
    id: s.id, titel: s.titel, pfad: s.pfad, bereich: s.bereich, sicht: istSichtbarkeit(s.sichtbarFuer) ? s.sichtbarFuer : "alle",
    inhaltMd: s.inhaltMd, autor: s.autorId ? namen.get(s.autorId) ?? null : null, geaendertAm: s.geaendertAm.toISOString(), geaendertVon: s.geaendertVon ? namen.get(s.geaendertVon) ?? null : null,
    versionen: versionen.map((v) => ({ nr: v.nr, autor: v.autorId ? namen.get(v.autorId) ?? null : null, zeit: v.zeit.toISOString(), hinweis: v.hinweis })),
    kommentare: kommentare.map((k) => ({ id: k.id, autor: k.autorId ? namen.get(k.autorId) ?? null : null, text: k.text, zeit: k.zeit.toISOString() })),
    rueckverweise: rueck, aufloesung, bloecke: markdownBloecke(s.inhaltMd),
    darfBearbeiten: darf(z, "wissen", "schreiben") && seiteAenderbar(s.sichtbarFuer, l),
    darfSichtbarkeit: l.owner || l.admin,
    darfKommentieren: darf(z, "wissen", "schreiben") && !l.extern,
  };
}

/** Eine alte Fassung lesen (für die Vorschau im Verlauf) */
export async function versionLesen(z: Zugriff, seiteId: string, nr: number): Promise<{ titel: string; inhaltMd: string; bloecke: SeitenDetail["bloecke"] }> {
  pruefe(z, "wissen", "lesen");
  const [s] = await db().select({ id: wissenSeite.id }).from(wissenSeite).where(and(eq(wissenSeite.id, seiteId), sichtbarFuer(z)));
  if (!s) throw new KeinZugriffFehler(KEINE_SEITE);
  const [v] = await db().select().from(wissenVersion).where(and(eq(wissenVersion.seiteId, seiteId), eq(wissenVersion.nr, nr)));
  if (!v) throw new KeinZugriffFehler("Diese Fassung gibt es nicht.");
  return { titel: v.titel, inhaltMd: v.inhaltMd, bloecke: markdownBloecke(v.inhaltMd) };
}
