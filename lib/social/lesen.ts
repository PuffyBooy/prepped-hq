import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe, konto, socialBufferPost, socialDatei, socialIdee, socialIdeeStimme, socialKanalPost, socialKommentar, socialPost } from "@/lib/db/schema";
import { bufferEingerichtet } from "@/lib/integrationen/buffer";
import { tagVon, uhrVon } from "@/lib/kalender-regeln";
import { personenMitRecht } from "@/lib/personen";
import { darf, KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import {
  freigabeLuecken, istKanal, istPostStatus, kennzahlenLesen, kennzahlenSumme, LEERE_KENNZAHLEN, socialSatz, utmLink, FORMATE,
  type Kanal, type Kennzahlen, type PostFormat,
} from "@/lib/social-regeln";
import type { BufferPostZeile, IdeeZeile, PostDetail, PostZeile, Sicht, SocialDaten } from "@/lib/social-typen";
import { postZahlenLesen, textAnfang } from "@/lib/social-zahlen-regeln";
import { bufferStatusLesen, ZAHLEN_TAGE } from "./zahlen";
import { youtubeAnzeige } from "./ausgang";
import { darfSelbstFreigeben, externePersonen, KEIN_POST } from "./zugriff";

/**
 * Social Media lesen. Recht „Social Media“ (lesen). Externe (Sarah) sehen nur Posts mit ihrem Grafik-Auftrag, keine Ideen und
 * keine Kennzahlen. „Ansehen als“ gilt nur für den Owner und ändert nur, was die Seite ZEIGT (zum Prüfen); wer was DARF, entscheidet
 * der Server bei jeder Aktion unabhängig davon.
 */

const formatVon = (f: string): PostFormat => ((FORMATE as readonly string[]).includes(f) ? (f as PostFormat) : "reel");

export function sichtVon(z: Zugriff, gewuenscht?: string | null): Sicht {
  if (istExtern(z)) return "extern";
  if (z.istOwner && (gewuenscht === "social" || gewuenscht === "extern")) return gewuenscht;
  return z.istOwner ? "owner" : "social";
}

export async function socialSeite(z: Zugriff, opt: { als?: string | null; jetzt?: Date } = {}): Promise<SocialDaten> {
  pruefe(z, "social", "lesen");
  const jetzt = opt.jetzt ?? new Date();
  const heute = wienerTag(jetzt);
  const sicht = sichtVon(z, opt.als);
  const extern = sicht === "extern";

  const seit = new Date(jetzt.getTime() - 60 * 24 * 3_600_000);
  const nurEigene = istExtern(z) ? eq(socialPost.grafikVon, z.konto.id) : extern ? isNotNull(socialPost.grafikVon) : sql`true`;
  const zeilen = await db().select().from(socialPost)
    .where(and(nurEigene, or(sql`${socialPost.status} <> 'veroeffentlicht'`, gte(socialPost.geplantFuer, seit))))
    .orderBy(asc(socialPost.geplantFuer), asc(socialPost.nummer));
  const ids = zeilen.map((p) => p.id);
  const kanaele = ids.length ? await db().select().from(socialKanalPost).where(inArray(socialKanalPost.postId, ids)) : [];
  const namen = new Map((await db().select({ id: konto.id, name: konto.name }).from(konto)).map((k) => [k.id, k.name]));

  const posts: PostZeile[] = zeilen.map((p) => {
    const ks = kanaele.filter((k) => k.postId === p.id && istKanal(k.kanal));
    return {
      id: p.id, nummer: p.nummer, titel: p.titel, format: formatVon(p.format), status: istPostStatus(p.status) ? p.status : "entwurf",
      geplantFuer: p.geplantFuer?.toISOString() ?? null, tag: p.geplantFuer ? tagVon(p.geplantFuer) : null, uhr: p.geplantFuer ? uhrVon(p.geplantFuer) : null,
      kanaele: ks.map((k) => ({ kanal: k.kanal as Kanal, status: k.status })),
      zustId: p.zustId, zustName: p.zustId ? namen.get(p.zustId) ?? null : null,
      grafikVon: p.grafikVon, grafikName: p.grafikVon ? namen.get(p.grafikVon) ?? null : null,
      aenderungText: p.aenderungText,
      kennzahlen: !extern && p.status === "veroeffentlicht" ? kennzahlenSumme(ks.map((k) => kennzahlenLesen(k.kennzahlenJson))) : null,
      kanalKennzahlen: !extern && p.status === "veroeffentlicht" ? ks.map((k) => ({ kanal: k.kanal as Kanal, kennzahlen: kennzahlenLesen(k.kennzahlenJson) ?? { ...LEERE_KENNZAHLEN } })) : [],
    };
  });

  let ideen: IdeeZeile[] = [];
  if (!extern) {
    const z1 = await db().select().from(socialIdee).where(eq(socialIdee.status, "offen")).orderBy(desc(socialIdee.stimmen), asc(socialIdee.erstelltAm));
    const meine = new Set((await db().select({ i: socialIdeeStimme.ideeId }).from(socialIdeeStimme).where(eq(socialIdeeStimme.kontoId, z.konto.id))).map((s) => s.i));
    ideen = z1.map((i) => ({ id: i.id, titel: i.titel, quelle: i.quelle, autor: i.autorId ? namen.get(i.autorId) ?? null : null, stimmen: i.stimmen, gestimmt: meine.has(i.id) }));
  }

  let bufferPosts: BufferPostZeile[] = [];
  let zahlenStand: string | null = null;
  if (!extern) {
    const bz = await db().select().from(socialBufferPost).where(gte(socialBufferPost.gesendetAm, new Date(jetzt.getTime() - ZAHLEN_TAGE * 86_400_000))).orderBy(desc(socialBufferPost.gesendetAm));
    const ids = bz.map((b) => b.bufferId);
    const hq = ids.length
      ? await db().select({ bufferId: socialKanalPost.bufferId, postId: socialKanalPost.postId, nummer: socialPost.nummer }).from(socialKanalPost).innerJoin(socialPost, eq(socialPost.id, socialKanalPost.postId)).where(inArray(socialKanalPost.bufferId, ids))
      : [];
    const hqNach = new Map(hq.map((h) => [h.bufferId, h]));
    bufferPosts = bz.filter((b) => istKanal(b.kanal)).map((b) => ({
      bufferId: b.bufferId, kanal: b.kanal as Kanal, titel: textAnfang(b.text), tag: wienerTag(b.gesendetAm), zahlen: postZahlenLesen(b.zahlenJson),
      hqPostId: hqNach.get(b.bufferId)?.postId ?? null, hqNummer: hqNach.get(b.bufferId)?.nummer ?? null,
    }));
    const staende = bz.map((b) => b.abgeglichenAm.getTime());
    zahlenStand = staende.length ? new Date(Math.max(...staende)).toISOString() : null;
  }

  const wartend = posts.filter((p) => p.status === "zur_freigabe").length;
  const kommend = posts.filter((p) => p.geplantFuer && new Date(p.geplantFuer) > jetzt && (p.status === "geplant" || p.status === "freigegeben")).sort((a, b) => (a.geplantFuer as string).localeCompare(b.geplantFuer as string))[0];
  const satz = extern
    ? posts.length === 0 ? "Dir ist gerade kein Post zugewiesen." : `${posts.length} ${posts.length === 1 ? "Post wartet" : "Posts warten"} auf deine Grafik.`
    : socialSatz(wartend, kommend?.tag && kommend.uhr ? { tag: kommend.tag, uhr: kommend.uhr } : null, heute);

  return {
    heute, sicht, satz, posts, bufferPosts, zahlenStand, ideen,
    personen: extern ? [] : await personenMitRecht("social", "schreiben", jetzt),
    grafikPersonen: extern ? [] : await externePersonen(jetzt),
    darfSchreiben: sicht !== "extern" && darf(z, "social", "schreiben") && !istExtern(z),
    darfFreigeben: sicht !== "extern" && darfSelbstFreigeben(z) && (!z.istOwner || sicht === "owner"),
    bufferVerbunden: bufferEingerichtet(),
    bufferZahlen: extern ? null : await bufferStatusLesen(),
    freigabeDirekt: sicht === "social" && !z.istOwner && darfSelbstFreigeben(z),
    youtube: await youtubeAnzeige(),
    darfYoutubeVerbinden: z.istOwner && sicht === "owner",
    darfSichtWechseln: z.istOwner,
  };
}

export async function postDetail(z: Zugriff, id: string): Promise<PostDetail> {
  pruefe(z, "social", "lesen");
  const [p] = await db().select().from(socialPost).where(eq(socialPost.id, id));
  if (!p || (istExtern(z) && p.grafikVon !== z.konto.id)) throw new KeinZugriffFehler(KEIN_POST);
  const extern = istExtern(z);
  const ks = await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id)).orderBy(asc(socialKanalPost.kanal));
  const kom = await db().select({ id: socialKommentar.id, autor: konto.name, text: socialKommentar.text, system: socialKommentar.system, zeit: socialKommentar.zeit })
    .from(socialKommentar).leftJoin(konto, eq(konto.id, socialKommentar.autorId)).where(eq(socialKommentar.postId, id)).orderBy(asc(socialKommentar.zeit));
  const dateien = await db().select({ id: socialDatei.id, name: socialDatei.name, mime: socialDatei.mime, groesse: socialDatei.groesse, von: konto.name })
    .from(socialDatei).leftJoin(konto, eq(konto.id, socialDatei.hochgeladenVon)).where(eq(socialDatei.postId, id)).orderBy(asc(socialDatei.erstelltAm));
  const [auf] = p.aufgabeId && !extern && darf(z, "aufgaben", "lesen") ? await db().select({ id: aufgabe.id, nummer: aufgabe.nummer }).from(aufgabe).where(eq(aufgabe.id, p.aufgabeId)) : [];
  const [freigeber] = p.freigabeVon ? await db().select({ n: konto.name }).from(konto).where(eq(konto.id, p.freigabeVon)) : [];
  const kanalListe = ks.filter((k) => istKanal(k.kanal)).map((k) => k.kanal as Kanal);
  return {
    id: p.id, text: p.text, hashtags: p.hashtags,
    aufgabe: auf ?? null,
    kommentare: kom.map((k) => ({ ...k, zeit: k.zeit.toISOString() })),
    dateien: dateien.map((d) => ({ ...d, bild: d.mime.startsWith("image/") })),
    kanalDetails: ks.filter((k) => istKanal(k.kanal)).map((k) => ({
      kanal: k.kanal as Kanal, status: k.status, fehler: k.fehler, utm: utmLink(k.kanal as Kanal, p.nummer),
      kennzahlen: extern ? null : kennzahlenLesen(k.kennzahlenJson),
    })),
    freigabeVon: freigeber?.n ?? null,
    freigabeAm: p.freigabeAm?.toISOString() ?? null,
    luecken: freigabeLuecken({ format: p.format, titel: p.titel, text: p.text, geplantFuer: p.geplantFuer, kanaele: kanalListe }),
  };
}

/** Eine Datei zu einem Post (Grafik) ausliefern: nur, wer den Post sehen darf */
export async function socialDateiLesen(z: Zugriff, id: string): Promise<{ name: string; mime: string; pfad: string }> {
  pruefe(z, "social", "lesen");
  const [d] = await db().select({ postId: socialDatei.postId, name: socialDatei.name, mime: socialDatei.mime, pfad: socialDatei.pfad }).from(socialDatei).where(eq(socialDatei.id, id));
  if (!d) throw new KeinZugriffFehler(KEIN_POST);
  const [p] = await db().select({ grafikVon: socialPost.grafikVon }).from(socialPost).where(eq(socialPost.id, d.postId));
  if (!p || (istExtern(z) && p.grafikVon !== z.konto.id)) throw new KeinZugriffFehler(KEIN_POST);
  return d;
}

export type { Kennzahlen };
