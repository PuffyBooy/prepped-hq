import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { z as zod } from "zod";
import { db } from "@/lib/db";
import { wissenFavorit, wissenKommentar, wissenSeite, wissenVersion } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import {
  bereichIds, kurzname, MAX_INHALT, MAX_KOMMENTAR, MAX_TITEL, seiteAenderbar, SICHTBARKEITEN, SICHTBAR_NAME, WISSEN_VORLAGEN, type Sichtbarkeit,
} from "@/lib/wissen-regeln";
import { KEINE_SEITE, leserVon, sichtbarFuer } from "./zugriff";

/**
 * Wissen schreiben. Recht „Wissen“ (voll), nie extern. Seiten „Nur Owner & Admin“ ändern nur Owner und Admin. Jede Fassung bleibt
 * erhalten (`wissen_version`): Zurücksetzen legt eine NEUE Fassung mit dem alten Inhalt an, nichts geht verloren.
 * Im Protokoll stehen: Seite anlegen, Sichtbarkeit ändern, Zurücksetzen, Löschen.
 */

const id = zod.string().uuid("Das ist keine gültige Angabe.");
const titel = zod.string().trim().min(1, "Die Seite braucht einen Titel.").max(MAX_TITEL, `Höchstens ${MAX_TITEL} Zeichen.`);
const inhalt = zod.string().max(MAX_INHALT, `Höchstens ${MAX_INHALT} Zeichen.`);

const neuEingabe = zod.object({ titel, bereich: zod.enum(bereichIds).default("firma"), vorlage: zod.string().max(20).optional() });
const speichernEingabe = zod.object({ id, titel: titel.optional(), inhalt: inhalt.optional(), bereich: zod.enum(bereichIds).optional() });
const wiederherstellenEingabe = zod.object({ id, nr: zod.number().int().min(1) });
const sichtbarEingabe = zod.object({ id, sicht: zod.enum(SICHTBARKEITEN) });
const kommentarEingabe = zod.object({ id, text: zod.string().trim().min(1, "Der Kommentar ist leer.").max(MAX_KOMMENTAR, `Höchstens ${MAX_KOMMENTAR} Zeichen.`) });
const idEingabe = zod.object({ id });

const lesen = <T>(schema: { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};

function schreibenPruefen(z: Zugriff): void {
  pruefe(z, "wissen", "schreiben");
  if (leserVon(z).extern) throw new KeinZugriffFehler("Externe Konten können in Wissen nur lesen.");
}

async function seiteHolen(z: Zugriff, seiteId: string) {
  const [s] = await db().select().from(wissenSeite).where(and(eq(wissenSeite.id, seiteId), sichtbarFuer(z)));
  if (!s) throw new KeinZugriffFehler(KEINE_SEITE);
  return s;
}

async function bearbeitbar(z: Zugriff, seiteId: string) {
  schreibenPruefen(z);
  const s = await seiteHolen(z, seiteId);
  if (!seiteAenderbar(s.sichtbarFuer, leserVon(z))) throw new KeinZugriffFehler("Diese Seite dürfen nur Owner und Admin ändern.");
  return s;
}

/** Eindeutigen Kurznamen finden (bei gleichem Titel -2, -3 …) */
async function freierPfad(titelText: string): Promise<string> {
  const basis = kurzname(titelText);
  for (let i = 1; i < 200; i++) {
    const kandidat = i === 1 ? basis : `${basis}-${i}`;
    const [da] = await db().select({ id: wissenSeite.id }).from(wissenSeite).where(eq(wissenSeite.pfad, kandidat));
    if (!da) return kandidat;
  }
  throw new Eingabefehler("Für diesen Titel gibt es zu viele gleiche Seiten.");
}

async function versionAnlegen(seiteId: string, autorId: string, t: string, md: string, hinweis = ""): Promise<number> {
  const [m] = await db().select({ n: sql<number>`coalesce(max(${wissenVersion.nr}), 0)::int` }).from(wissenVersion).where(eq(wissenVersion.seiteId, seiteId));
  const nr = (m?.n ?? 0) + 1;
  await db().insert(wissenVersion).values({ seiteId, nr, titel: t, inhaltMd: md, autorId, hinweis });
  return nr;
}

export async function seiteAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string; pfad: string }> {
  schreibenPruefen(z);
  const e = lesen(neuEingabe, roh);
  const vorlage = WISSEN_VORLAGEN.find((v) => v.id === e.vorlage);
  const md = vorlage?.inhalt ?? "";
  const pfad = await freierPfad(e.titel);
  const [s] = await db().insert(wissenSeite).values({ titel: e.titel, pfad, bereich: e.bereich, inhaltMd: md, autorId: z.konto.id, geaendertVon: z.konto.id }).returning({ id: wissenSeite.id });
  if (!s) throw new Error("Seite wurde nicht angelegt.");
  await versionAnlegen(s.id, z.konto.id, e.titel, md, vorlage && vorlage.id !== "leer" ? `Aus Vorlage „${vorlage.name}“` : "");
  await protokolliere(z.akteur, "Wissen-Seite angelegt", e.titel, "wissen");
  return { id: s.id, pfad };
}

/** Titel, Inhalt oder Bereich speichern. Ändert sich der Inhalt oder Titel, entsteht eine neue Fassung. */
export async function seiteSpeichern(z: Zugriff, roh: unknown): Promise<{ neueFassung: number | null }> {
  const e = lesen(speichernEingabe, roh);
  const s = await bearbeitbar(z, e.id);
  const neuTitel = e.titel ?? s.titel;
  const neuInhalt = e.inhalt ?? s.inhaltMd;
  const neuBereich = e.bereich ?? s.bereich;
  const inhaltGeaendert = neuTitel !== s.titel || neuInhalt !== s.inhaltMd;
  if (!inhaltGeaendert && neuBereich === s.bereich) return { neueFassung: null };
  await db().update(wissenSeite).set({ titel: neuTitel, inhaltMd: neuInhalt, bereich: neuBereich, geaendertVon: z.konto.id, geaendertAm: new Date() }).where(eq(wissenSeite.id, s.id));
  const nr = inhaltGeaendert ? await versionAnlegen(s.id, z.konto.id, neuTitel, neuInhalt) : null;
  return { neueFassung: nr };
}

/** Auf eine alte Fassung zurücksetzen: Der Inhalt von damals wird die neue, aktuelle Fassung (die Zwischenstände bleiben im Verlauf). */
export async function versionWiederherstellen(z: Zugriff, roh: unknown): Promise<{ neueFassung: number }> {
  const e = lesen(wiederherstellenEingabe, roh);
  const s = await bearbeitbar(z, e.id);
  const [v] = await db().select().from(wissenVersion).where(and(eq(wissenVersion.seiteId, s.id), eq(wissenVersion.nr, e.nr)));
  if (!v) throw new Eingabefehler("Diese Fassung gibt es nicht.");
  await db().update(wissenSeite).set({ titel: v.titel, inhaltMd: v.inhaltMd, geaendertVon: z.konto.id, geaendertAm: new Date() }).where(eq(wissenSeite.id, s.id));
  const nr = await versionAnlegen(s.id, z.konto.id, v.titel, v.inhaltMd, `Zurückgesetzt auf Fassung ${v.nr}`);
  await protokolliere(z.akteur, `Wissen-Seite auf Fassung ${v.nr} zurückgesetzt`, s.titel, "wissen");
  return { neueFassung: nr };
}

/** Nur Owner und Admin */
export async function sichtbarkeitSetzen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const l = leserVon(z);
  if (!l.owner && !l.admin) throw new KeinZugriffFehler("Die Sichtbarkeit ändern nur Owner und Admin.");
  const e = lesen(sichtbarEingabe, roh);
  const s = await seiteHolen(z, e.id);
  if (s.sichtbarFuer === e.sicht) return;
  await db().update(wissenSeite).set({ sichtbarFuer: e.sicht, geaendertAm: new Date() }).where(eq(wissenSeite.id, s.id));
  await protokolliere(z.akteur, "Wissen-Sichtbarkeit geändert", `${s.titel}: ${SICHTBAR_NAME[s.sichtbarFuer as Sichtbarkeit] ?? s.sichtbarFuer} → ${SICHTBAR_NAME[e.sicht]}`, "wissen");
}

/** Nur Owner und Admin */
export async function seiteLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const l = leserVon(z);
  if (!l.owner && !l.admin) throw new KeinZugriffFehler("Seiten löschen nur Owner und Admin.");
  const { id: seiteId } = lesen(idEingabe, roh);
  const s = await seiteHolen(z, seiteId);
  await db().delete(wissenSeite).where(eq(wissenSeite.id, s.id));
  await protokolliere(z.akteur, "Wissen-Seite gelöscht", s.titel, "wissen");
}

export async function kommentieren(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(kommentarEingabe, roh);
  const s = await seiteHolen(z, e.id);
  await db().insert(wissenKommentar).values({ seiteId: s.id, autorId: z.konto.id, text: e.text });
}

/** Favorit (★) an- oder ausschalten; jede Person hat ihre eigenen */
export async function favoritUmschalten(z: Zugriff, roh: unknown): Promise<{ favorit: boolean }> {
  pruefe(z, "wissen", "lesen");
  const { id: seiteId } = lesen(idEingabe, roh);
  const s = await seiteHolen(z, seiteId);
  const weg = await db().delete(wissenFavorit).where(and(eq(wissenFavorit.seiteId, s.id), eq(wissenFavorit.kontoId, z.konto.id))).returning({ id: wissenFavorit.id });
  if (weg.length === 0) await db().insert(wissenFavorit).values({ seiteId: s.id, kontoId: z.konto.id });
  return { favorit: weg.length === 0 };
}

