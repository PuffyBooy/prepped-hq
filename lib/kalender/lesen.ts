import "server-only";
import { and, asc, eq, gt, gte, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { sichtbar as aufgabeSichtbar } from "@/lib/aufgaben/zugriff";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { aufgabe, foerderung, frist, googleVerbindung, konto, rolle, socialKanalPost, socialPost, termin } from "@/lib/db/schema";
import { googleEingerichtet } from "@/lib/integrationen/google-kalender";
import {
  GOOGLE_BESCHAEFTIGT, istEbene, nachBeginn, seitenSatz, tagVon, ueberschneidetSchule, uhrVon, vorkommen, wienerZeit,
  type Ebene, type Wiederholung,
} from "@/lib/kalender-regeln";
import type { GoogleStatus, KalenderDaten, KalenderEintrag, KalenderPerson } from "@/lib/kalender-typen";
import { sichtbarFuer as fristSichtbar } from "@/lib/fristen/zugriff";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { KANAL_NAME, nummerText } from "@/lib/social-regeln";
import { googleSicht, personenFuerKalender, teilnehmerIds, terminAenderbar, terminSichtbar } from "./zugriff";

/**
 * Daten für die Seite „Kalender“ und die Karte „Heutige Termine“: alles im gewünschten Zeitraum, was die Person sehen darf.
 * Echte Termine (HQ und Google) kommen aus `termin`, dazu als Ebene „Deadlines“ die Fristen der Aufgaben und von
 * Förderungen & Fristen (nur, was die Person dort auch sehen darf), dazu als Ebene „Social-Posts“ die geplanten Posts aus Social
 * Media (Etappe 9; nur wer Social Media sehen darf und kein externes Konto). Releases kommen mit ihrer Etappe; bis dahin ist diese
 * Ebene leer (außer eigenen Terminen auf dieser Ebene).
 */

const kontoName = (k: KalenderPerson | undefined) => k?.name ?? null;

export async function schulePersonen(): Promise<KalenderPerson[]> {
  return db()
    .select({ id: konto.id, name: konto.name, farbe: konto.farbe })
    .from(konto)
    .innerJoin(rolle, eq(rolle.id, konto.rolleId))
    .where(and(eq(konto.status, "aktiv"), eq(rolle.schluessel, "owner")))
    .orderBy(asc(konto.name));
}

export async function googleStatus(z: Zugriff): Promise<GoogleStatus> {
  const [v] = await db().select().from(googleVerbindung).where(eq(googleVerbindung.kontoId, z.konto.id));
  return { eingerichtet: googleEingerichtet(), verbunden: Boolean(v), mail: v?.googleMail || null, letzterSync: v?.letzterSync?.toISOString() ?? null, fehler: v?.fehler ?? null };
}

type Optionen = { abgeleitet?: boolean };

/** Die Einträge zwischen zwei Wiener Tagen (beide eingeschlossen) */
export async function eintraegeLesen(z: Zugriff, von: string, bis: string, opt: Optionen = {}): Promise<{ eintraege: KalenderEintrag[]; schule: KalenderPerson[] }> {
  pruefe(z, "kalender", "lesen");
  const vonD = wienerZeit(von, "00:00");
  const bisD = wienerZeit(tageDazu(bis, 1), "00:00");
  const schule = await schulePersonen();
  const schuleIds = new Set(schule.map((s) => s.id));

  const zeilen = await db().select().from(termin).where(and(lt(termin.start, bisD), or(gt(termin.ende, vonD), ne(termin.wiederholung, "keine")))).orderBy(asc(termin.start));
  const tn = await teilnehmerIds(zeilen.map((t) => t.id));
  const kontoIds = [...new Set(zeilen.flatMap((t) => [...(t.erstellerId ? [t.erstellerId] : []), ...(tn.get(t.id) ?? [])]))];
  const personen = new Map<string, KalenderPerson>();
  if (kontoIds.length > 0) for (const k of await db().select({ id: konto.id, name: konto.name, farbe: konto.farbe }).from(konto).where(inArray(konto.id, kontoIds))) personen.set(k.id, k);

  const eintraege: KalenderEintrag[] = [];
  for (const t of zeilen) {
    const teilnehmer = tn.get(t.id) ?? [];
    const ebene: Ebene = istEbene(t.ebene) ? t.ebene : "team";
    const gemeinsam = { erstellerId: t.erstellerId, teilnehmerIds: teilnehmer };
    let maske = false;
    if (t.quelle === "google") {
      const sicht = googleSicht(z, t);
      if (sicht === "keine") continue;
      maske = sicht === "beschaeftigt";
    } else if (!terminSichtbar(z, { ...gemeinsam, ebene })) continue;

    const beteiligte = [...(t.erstellerId ? [t.erstellerId] : []), ...teilnehmer];
    for (const v of vorkommen(t, vonD, bisD)) {
      const tagVonV = tagVon(v.start);
      const tagBisV = tagVon(new Date(Math.max(v.start.getTime(), v.ende.getTime() - 1)));
      eintraege.push({
        schluessel: `${t.id}@${v.start.toISOString()}`,
        id: t.id,
        quelle: t.quelle === "google" ? "google" : "hq",
        ebene: t.quelle === "google" ? "google" : ebene,
        titel: maske ? GOOGLE_BESCHAEFTIGT : t.titel,
        ganztag: t.ganztag,
        tagVon: tagVonV, tagBis: tagBisV,
        serieTagVon: tagVon(t.start), serieTagBis: tagVon(new Date(Math.max(t.start.getTime(), t.ende.getTime() - 1))),
        start: v.start.toISOString(), ende: v.ende.toISOString(),
        startUhr: uhrVon(v.start), endeUhr: uhrVon(v.ende),
        wiederholung: (t.wiederholung as Wiederholung) ?? "keine",
        erinnerungMin: maske ? 0 : t.erinnerungMin,
        notiz: maske ? "" : t.notiz,
        teilnehmer: maske ? [] : teilnehmer.map((id) => personen.get(id)).filter((p): p is KalenderPerson => Boolean(p)),
        erstellerName: maske ? null : kontoName(t.erstellerId ? personen.get(t.erstellerId) : undefined),
        beschaeftigt: maske,
        googleBesitzer: t.quelle === "google" ? kontoName(t.erstellerId ? personen.get(t.erstellerId) : undefined) : null,
        darfAendern: !maske && terminAenderbar(z, { ...gemeinsam, ebene, quelle: t.quelle }),
        schule: !maske && beteiligte.some((b) => schuleIds.has(b)) && ueberschneidetSchule(v.start, v.ende, t.ganztag),
        link: null,
      });
    }
  }
  if (opt.abgeleitet !== false) eintraege.push(...(await abgeleitet(z, von, bis)));
  return { eintraege: eintraege.sort((a, b) => a.tagVon.localeCompare(b.tagVon) || nachBeginn(a, b)), schule };
}

/** Ebene „Deadlines“: Fristen von Aufgaben und von Förderungen & Fristen (nur sichtbare, nur offene) */
async function abgeleitet(z: Zugriff, von: string, bis: string): Promise<KalenderEintrag[]> {
  const ergebnis: KalenderEintrag[] = [];
  const eintrag = (id: string, quelle: "aufgabe" | "frist", titel: string, tag: string, teilnehmer: KalenderPerson[], link: string): KalenderEintrag => ({
    schluessel: `${id}@${tag}`, id, quelle, ebene: "deadline", titel, ganztag: true, tagVon: tag, tagBis: tag, serieTagVon: tag, serieTagBis: tag,
    start: wienerZeit(tag, "00:00").toISOString(), ende: wienerZeit(tageDazu(tag, 1), "00:00").toISOString(), startUhr: "00:00", endeUhr: "00:00",
    wiederholung: "keine", erinnerungMin: 0, notiz: "", teilnehmer, erstellerName: null, beschaeftigt: false, googleBesitzer: null, darfAendern: false, schule: false, link,
  });

  if (darf(z, "aufgaben", "lesen")) {
    const zeilen = await db()
      .select({ id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, frist: aufgabe.frist, zId: konto.id, zName: konto.name, zFarbe: konto.farbe })
      .from(aufgabe)
      .leftJoin(konto, eq(konto.id, aufgabe.zustaendigId))
      .where(and(aufgabeSichtbar(z), ne(aufgabe.status, "erledigt"), sql`aufgabe.frist >= ${von} and aufgabe.frist <= ${bis}`))
      .orderBy(asc(aufgabe.frist), asc(aufgabe.nummer));
    for (const a of zeilen) {
      if (!a.frist) continue;
      ergebnis.push(eintrag(`aufgabe:${a.id}`, "aufgabe", `PRE-${a.nummer} ${a.titel}`, a.frist, a.zId ? [{ id: a.zId, name: a.zName ?? "", farbe: a.zFarbe ?? "" }] : [], `/aufgaben?aufgabe=${a.id}`));
    }
  }

  // Fristen: wer Förderungen & Fristen sehen darf, sieht sie (Externe nur eigene); wem eine Frist zugewiesen ist, sieht sie immer
  const sichtbarRecht = darf(z, "foerderungen", "lesen") ? fristSichtbar(z, frist.zustId) : sql`false`;
  const zeilen = await db()
    .select({ id: frist.id, titel: frist.titel, datum: frist.datum, zId: konto.id, zName: konto.name, zFarbe: konto.farbe, antragId: foerderung.id, antragName: foerderung.programm })
    .from(frist)
    .leftJoin(konto, eq(konto.id, frist.zustId))
    .leftJoin(foerderung, eq(foerderung.fristId, frist.id))
    .where(and(eq(frist.erledigt, false), sql`${frist.datum} >= ${von} and ${frist.datum} <= ${bis}`, or(eq(frist.zustId, z.konto.id), sichtbarRecht)))
    .orderBy(asc(frist.datum), asc(frist.titel));
  for (const f of zeilen) {
    const link = darf(z, "foerderungen", "lesen") ? (f.antragId ? `/foerderungen?antrag=${f.antragId}` : "/foerderungen") : null;
    ergebnis.push(eintrag(`frist:${f.id}`, "frist", `Frist: ${f.titel}${f.antragName ? ` (${f.antragName})` : ""}`, f.datum, f.zId ? [{ id: f.zId, name: f.zName ?? "", farbe: f.zFarbe ?? "" }] : [], link ?? ""));
  }

  // Ebene „Social-Posts“: Posts mit Termin (Externe nicht: sie sehen den Kalender ohnehin nicht, und Social zeigt ihnen nur ihre Aufträge)
  if (darf(z, "social", "lesen") && !istExtern(z)) {
    const posts = await db().select({ id: socialPost.id, nummer: socialPost.nummer, titel: socialPost.titel, geplantFuer: socialPost.geplantFuer, status: socialPost.status, zId: konto.id, zName: konto.name, zFarbe: konto.farbe })
      .from(socialPost).leftJoin(konto, eq(konto.id, socialPost.zustId))
      .where(and(isNotNull(socialPost.geplantFuer), gte(socialPost.geplantFuer, wienerZeit(von, "00:00")), lt(socialPost.geplantFuer, wienerZeit(tageDazu(bis, 1), "00:00"))))
      .orderBy(asc(socialPost.geplantFuer));
    const kanaele = posts.length ? await db().select({ postId: socialKanalPost.postId, kanal: socialKanalPost.kanal }).from(socialKanalPost).where(inArray(socialKanalPost.postId, posts.map((p) => p.id))) : [];
    for (const p of posts) {
      const start = p.geplantFuer as Date;
      const ende = new Date(start.getTime() + 30 * 60_000);
      const tag = tagVon(start);
      const kn = kanaele.filter((k) => k.postId === p.id).map((k) => KANAL_NAME[k.kanal as keyof typeof KANAL_NAME] ?? k.kanal).join(", ");
      ergebnis.push({
        schluessel: `social:${p.id}@${start.toISOString()}`, id: `social:${p.id}`, quelle: "social", ebene: "social",
        titel: `${nummerText(p.nummer)} ${p.titel}${kn ? ` (${kn})` : ""}${p.status === "entwurf" ? " · Entwurf" : p.status === "zur_freigabe" ? " · wartet auf Freigabe" : ""}`,
        ganztag: false, tagVon: tag, tagBis: tag, serieTagVon: tag, serieTagBis: tag, start: start.toISOString(), ende: ende.toISOString(), startUhr: uhrVon(start), endeUhr: uhrVon(ende),
        wiederholung: "keine", erinnerungMin: 0, notiz: "", teilnehmer: p.zId ? [{ id: p.zId, name: p.zName ?? "", farbe: p.zFarbe ?? "" }] : [], erstellerName: null,
        beschaeftigt: false, googleBesitzer: null, darfAendern: false, schule: false, link: `/social?post=${p.id}`,
      });
    }
  }
  return ergebnis.map((e) => (e.link === "" ? { ...e, link: null } : e));
}

/** Der eine Satz unter der Überschrift: Termine von heute, die noch kommen, und die nächste Frist */
export async function satzFuer(z: Zugriff, jetzt: Date = new Date()): Promise<string> {
  const heute = tagVon(jetzt);
  const { eintraege } = await eintraegeLesen(z, heute, tageDazu(heute, 60));
  const heuteNoch = eintraege.filter((e) => e.quelle !== "aufgabe" && e.quelle !== "frist" && e.quelle !== "social" && !e.beschaeftigt && e.tagVon <= heute && e.tagBis >= heute && new Date(e.ende) > jetzt);
  const frist = eintraege.filter((e) => e.ebene === "deadline" && e.tagVon > heute).sort((a, b) => a.tagVon.localeCompare(b.tagVon))[0];
  return seitenSatz(heuteNoch, frist ? { titel: frist.titel.replace(/^PRE-\d+ /, "").replace(/^Frist: /, ""), tag: frist.tagVon } : null);
}

export async function datenLesen(z: Zugriff, von: string, bis: string, jetzt: Date = new Date(), mitSatz = false): Promise<KalenderDaten> {
  const { eintraege, schule } = await eintraegeLesen(z, von, bis);
  const extern = istExtern(z);
  return {
    heute: tagVon(jetzt), von, bis, eintraege,
    personen: extern ? [] : await personenFuerKalender(jetzt),
    schulePersonen: extern ? [] : schule,
    ich: z.konto.id,
    darfSchreiben: darf(z, "kalender", "schreiben") && !extern,
    darfAufgabe: darf(z, "aufgaben", "schreiben") && !extern,
    google: await googleStatus(z),
    satz: mitSatz ? await satzFuer(z, jetzt) : "",
  };
}

export type HeuteTermin = { schluessel: string; id: string; titel: string; zeit: string; ganztag: boolean; beschaeftigt: boolean; ebene: Ebene; vorbei: boolean };

/** Karte „Heutige Termine“ auf Heute: nur echte Termine (HQ, Google als „Beschäftigt“), keine Fristen (die haben ihre eigene Karte) */
export async function termineHeute(z: Zugriff, jetzt: Date = new Date()): Promise<{ termine: HeuteTermin[]; darfSeite: boolean; darfSchreiben: boolean }> {
  const darfSeite = darf(z, "kalender", "lesen");
  if (!darfSeite) return { termine: [], darfSeite, darfSchreiben: false };
  const heute = tagVon(jetzt);
  const { eintraege } = await eintraegeLesen(z, heute, heute, { abgeleitet: false });
  const termine = eintraege
    .filter((e) => e.ebene !== "deadline" || e.quelle === "hq")
    .map((e) => ({ schluessel: e.schluessel, id: e.id, titel: e.titel, zeit: e.ganztag ? "ganztägig" : `${e.startUhr}–${e.endeUhr}`, ganztag: e.ganztag, beschaeftigt: e.beschaeftigt, ebene: e.ebene, vorbei: new Date(e.ende) <= jetzt }));
  return { termine, darfSeite, darfSchreiben: darf(z, "kalender", "schreiben") && !istExtern(z) };
}
