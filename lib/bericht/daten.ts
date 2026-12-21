import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { fensterZeiten, type BerichtDaten, type BerichtFenster } from "@/lib/bericht-regeln";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe, frist, konto, postfachGespraech, releaseNotiz, socialKanalPost, socialPost } from "@/lib/db/schema";
import { kennzahlenLesen } from "@/lib/integrationen/prepped";
import { kennzahlenSchema } from "@/lib/prepped-vertrag";
import { REL_BEREICH_NAME, istRelBereich } from "@/lib/releases-regeln";
import { KANAL_NAME, istKanal, kennzahlenLesen as socialKennzahlen, kennzahlenSumme } from "@/lib/social-regeln";
import { mitSpeicher } from "@/lib/zahlen/speicher";

/**
 * Die Zahlen des Wochenberichts sammeln. Läuft im Worker (ohne angemeldete Person) und bei „Zahlen neu holen“.
 *
 * DATENSCHUTZ (CLAUDE.md): Es kommen nur Summen und Titel aus dem Team ins Ergebnis. Aus dem Postfach, den Meldungen und den Schul-
 * Anfragen werden nur ZAHLEN gelesen (nie Betreff, Absender oder Text). Aufgaben, die aus Postfach, Meldungen oder Schulen entstanden
 * sind, zeigen nur ihre Zahl, nie ihren Titel (der könnte einen Namen enthalten). Aus Prepped kommen nur die Kennzahlen der
 * Lese-Schnittstelle (Summen).
 */

const AUFGABEN_QUELLEN_MIT_TITEL = ["manuell", "chat"];
const FRIST_TAGE = 14;
const MAX_LISTE = 12;

const zahl = (r: { n: number | string }[] | undefined): number => Number(r?.[0]?.n ?? 0);

export async function berichtDatenSammeln(fenster: Pick<BerichtFenster, "von" | "bis">, jetzt: Date = new Date()): Promise<BerichtDaten> {
  const heute = wienerTag(jetzt);
  const { von, bis } = fensterZeiten(fenster);

  // ---- Zahlen aus Prepped (Zwischenspeicher, sonst Lese-Schnittstelle; ohne Verbindung: Hinweis) ----
  const kz = await mitSpeicher("kennzahlen:7", kennzahlenSchema, () => kennzahlenLesen(7), { maxAlterMs: 30 * 60_000, jetzt });
  let zahlen: BerichtDaten["zahlen"] = null;
  let zahlenHinweis: string | null = null;
  if (kz.zustand === "ok" || kz.zustand === "veraltet") {
    const k = kz.daten;
    zahlen = {
      stand: kz.stand, beispiel: kz.zustand === "ok" ? kz.beispiel : false, veraltet: kz.zustand === "veraltet",
      neueKonten: k.konten.neu, kontenGesamt: k.konten.gesamt, aktivWoche: k.aktiv.wau, northStar: k.northStar.wert, northStarVorwoche: k.northStar.vorwoche,
      lernseiten: k.lernseiten.summe, kiKosten: k.kiKosten.summe, kiJeAktiv: k.kiKosten.jeAktiv, fehlerrate: k.fehlerrate, offeneSchulAnfragen: k.offeneSchulAnfragen,
    };
  } else {
    zahlenHinweis = kz.zustand === "nicht_verbunden" ? "Prepped ist nicht verbunden, darum gibt es hier keine Zahlen." : "Die Zahlen aus Prepped waren nicht erreichbar.";
  }

  // ---- Aufgaben (nur oberste Ebene, Unteraufgaben zählen nicht doppelt) ----
  const hauptAufgabe = isNull(aufgabe.elternId);
  const [erl, neu, offen, ueber, review, liste] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(aufgabe).where(and(hauptAufgabe, eq(aufgabe.status, "erledigt"), gte(aufgabe.erledigtAm, von), lt(aufgabe.erledigtAm, bis))),
    db().select({ n: sql<number>`count(*)::int` }).from(aufgabe).where(and(hauptAufgabe, gte(aufgabe.erstelltAm, von), lt(aufgabe.erstelltAm, bis))),
    db().select({ n: sql<number>`count(*)::int` }).from(aufgabe).where(and(hauptAufgabe, ne(aufgabe.status, "erledigt"))),
    db().select({ n: sql<number>`count(*)::int` }).from(aufgabe).where(and(hauptAufgabe, ne(aufgabe.status, "erledigt"), isNotNull(aufgabe.frist), lt(aufgabe.frist, heute))),
    db().select({ n: sql<number>`count(*)::int` }).from(aufgabe).where(and(hauptAufgabe, eq(aufgabe.status, "review"))),
    db().select({ nummer: aufgabe.nummer, titel: aufgabe.titel }).from(aufgabe)
      .where(and(hauptAufgabe, eq(aufgabe.status, "erledigt"), gte(aufgabe.erledigtAm, von), lt(aufgabe.erledigtAm, bis), inArray(aufgabe.quelle, AUFGABEN_QUELLEN_MIT_TITEL)))
      .orderBy(desc(aufgabe.erledigtAm), asc(aufgabe.nummer)).limit(MAX_LISTE),
  ]);

  // ---- Social ----
  const veroeff = await db().select({ post: socialPost, kanal: socialKanalPost }).from(socialPost)
    .innerJoin(socialKanalPost, eq(socialKanalPost.postId, socialPost.id))
    .where(and(eq(socialPost.status, "veroeffentlicht"), gte(socialPost.geplantFuer, new Date(von.getTime() - 30 * 24 * 3_600_000))));
  const imFenster = veroeff.filter((x) => {
    const t = (x.kanal.veroeffentlichtAm ?? x.post.geplantFuer)?.getTime();
    return t !== undefined && t >= von.getTime() && t < bis.getTime();
  });
  const posts = new Map<string, { titel: string; kanaele: string[] }>();
  for (const x of imFenster) {
    const p = posts.get(x.post.id) ?? { titel: x.post.titel, kanaele: [] };
    if (istKanal(x.kanal.kanal)) p.kanaele.push(KANAL_NAME[x.kanal.kanal]);
    posts.set(x.post.id, p);
  }
  const naechste7 = new Date(jetzt.getTime() + 7 * 24 * 3_600_000);
  const [geplant, wartet, entwuerfe] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(socialPost).where(and(inArray(socialPost.status, ["freigegeben", "geplant"]), gte(socialPost.geplantFuer, jetzt), lt(socialPost.geplantFuer, naechste7))),
    db().select({ n: sql<number>`count(*)::int` }).from(socialPost).where(eq(socialPost.status, "zur_freigabe")),
    db().select({ n: sql<number>`count(*)::int` }).from(socialPost).where(eq(socialPost.status, "entwurf")),
  ]);

  // ---- Postfach: nur Zahlen ----
  const nichtErledigt = ne(postfachGespraech.status, "erledigt");
  const [pOffen, pWartet, pOhne, pNeu, pErledigt] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(postfachGespraech).where(eq(postfachGespraech.status, "offen")),
    db().select({ n: sql<number>`count(*)::int` }).from(postfachGespraech).where(eq(postfachGespraech.status, "wartet")),
    db().select({ n: sql<number>`count(*)::int` }).from(postfachGespraech).where(and(nichtErledigt, isNull(postfachGespraech.zustId))),
    db().select({ n: sql<number>`count(*)::int` }).from(postfachGespraech).where(and(gte(postfachGespraech.erstelltAm, von), lt(postfachGespraech.erstelltAm, bis))),
    db().select({ n: sql<number>`count(*)::int` }).from(postfachGespraech).where(and(gte(postfachGespraech.erledigtAm, von), lt(postfachGespraech.erledigtAm, bis))),
  ]);

  // ---- Fristen (ohne die Schritte aus dem Schul-CRM, die gehören auf „Schulen“) ----
  const keineSchule = sql`not exists (select 1 from schule_kontakt s where s.frist_id = ${frist.id})`;
  const [fUeber, fNaechste] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(frist).where(and(eq(frist.erledigt, false), lt(frist.datum, heute), keineSchule)),
    db().select({ titel: frist.titel, datum: frist.datum, zustaendig: konto.name }).from(frist).leftJoin(konto, eq(konto.id, frist.zustId))
      .where(and(eq(frist.erledigt, false), gte(frist.datum, heute), lte(frist.datum, tageDazu(heute, FRIST_TAGE)), keineSchule)).orderBy(asc(frist.datum), asc(frist.titel)).limit(MAX_LISTE),
  ]);

  // ---- Releases (Änderungen, die in der Woche live gingen) ----
  const rel = await db().select({ text: releaseNotiz.textMd, bereich: releaseNotiz.bereich, oeffentlich: releaseNotiz.oeffentlich }).from(releaseNotiz)
    .where(and(gte(releaseNotiz.gemergtAm, von), lt(releaseNotiz.gemergtAm, bis))).orderBy(desc(releaseNotiz.gemergtAm)).limit(100);

  return {
    version: 1,
    von: fenster.von,
    bis: fenster.bis,
    zahlen,
    zahlenHinweis,
    aufgaben: { erledigt: zahl(erl), neu: zahl(neu), offen: zahl(offen), ueberfaellig: zahl(ueber), imReview: zahl(review), erledigtListe: liste },
    social: {
      veroeffentlicht: [...posts.values()],
      kennzahlen: kennzahlenSumme(imFenster.map((x) => socialKennzahlen(x.kanal.kennzahlenJson))),
      geplantNaechste7: zahl(geplant), wartetAufFreigabe: zahl(wartet), entwuerfe: zahl(entwuerfe),
    },
    postfach: { offen: zahl(pOffen), wartet: zahl(pWartet), ohneZustaendige: zahl(pOhne), neu: zahl(pNeu), erledigt: zahl(pErledigt) },
    fristen: { ueberfaellig: zahl(fUeber), naechste: fNaechste.map((f) => ({ titel: f.titel, datum: f.datum, zustaendig: f.zustaendig ?? null })) },
    releases: {
      gesamt: rel.length, fuerNutzer: rel.filter((r) => r.oeffentlich).length,
      liste: rel.slice(0, MAX_LISTE).map((r) => ({ text: r.text, bereich: istRelBereich(r.bereich) ? REL_BEREICH_NAME[r.bereich] : r.bereich })),
    },
  };
}
