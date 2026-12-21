import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe, konto, roadmapThema, roadmapThemaAufgabe, wunsch } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { preppedEingerichtet } from "@/lib/integrationen/prepped";
import { personenMitRecht } from "@/lib/personen";
import type { PersonAuswahl } from "@/lib/postfach-typen";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { fortschritt, kannBenachrichtigen, naechsteZeitraeume, OFFENE_WUNSCH_STATUS, wuenscheSatz } from "@/lib/roadmap-regeln";

/**
 * Roadmap & Wünsche lesen. Recht „Roadmap“ (lesen). Themen und Wünsche gehören dem HQ; die Wünsche aus Prepped kommen anonym über den
 * Worker (lib/roadmap/abgleich.ts): nur Text, Rolle, Stimmen, nie ein Konto. Der Fortschritt eines Themas kommt aus den verknüpften
 * HQ-Aufgaben (PRs aus GitHub kommen mit Etappe 10).
 */

export const BEISPIEL_PRAEFIX = "beispiel-";

export type ThemaAufgabe = { id: string; nummer: number; titel: string; status: string };
export type ThemaZeile = {
  id: string; titel: string; beschreibung: string; zeitraum: string; status: string; zustId: string | null; zustName: string | null;
  fortschritt: { prozent: number; erledigt: number; gesamt: number } | null; aufgaben: ThemaAufgabe[];
};
export type WunschZeile = {
  id: string; text: string; rolle: string; quelle: string; stimmen: number; status: string; themaId: string | null; themaTitel: string | null;
  aufgabeId: string | null; aufgabeNummer: number | null; begruendung: string | null; liveAm: string | null; liveGemeldetAm: string | null;
  erstelltAm: string; kannBenachrichtigen: boolean; beispiel: boolean;
};
export type RoadmapSeite = {
  heute: string; themen: ThemaZeile[]; wuensche: WunschZeile[]; zuletztLive: WunschZeile[]; personen: PersonAuswahl[]; zeitraeume: string[];
  darfSchreiben: boolean; darfAufgaben: boolean; preppedVerbunden: boolean; hatBeispiele: boolean; satz: string; offen: number; neu: number;
};

export async function roadmapSeite(z: Zugriff, jetzt: Date = new Date()): Promise<RoadmapSeite> {
  pruefe(z, "roadmap", "lesen");
  const heute = wienerTag(jetzt);
  const darfAufgaben = darf(z, "aufgaben", "lesen");
  const themen = await db().select({ t: roadmapThema, zustName: konto.name }).from(roadmapThema).leftJoin(konto, eq(konto.id, roadmapThema.zustId)).orderBy(roadmapThema.zeitraum, roadmapThema.titel);
  const verkn = themen.length ? await db().select({ themaId: roadmapThemaAufgabe.themaId, id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, status: aufgabe.status })
    .from(roadmapThemaAufgabe).innerJoin(aufgabe, eq(aufgabe.id, roadmapThemaAufgabe.aufgabeId)).where(inArray(roadmapThemaAufgabe.themaId, themen.map((t) => t.t.id))) : [];
  const themaZeilen: ThemaZeile[] = themen.map(({ t, zustName }) => {
    const a = verkn.filter((v) => v.themaId === t.id);
    return {
      id: t.id, titel: t.titel, beschreibung: t.beschreibung, zeitraum: t.zeitraum, status: t.status, zustId: t.zustId, zustName: zustName ?? null,
      fortschritt: fortschritt(a.map((x) => x.status)), aufgaben: darfAufgaben ? a.map(({ id, nummer, titel, status }) => ({ id, nummer, titel, status })) : [],
    };
  });
  const roh = await db().select({ w: wunsch, thema: roadmapThema.titel, aufgabeNummer: aufgabe.nummer }).from(wunsch)
    .leftJoin(roadmapThema, eq(roadmapThema.id, wunsch.themaId)).leftJoin(aufgabe, eq(aufgabe.id, wunsch.aufgabeId)).where(eq(wunsch.installation, aktiveInstallation())).orderBy(desc(wunsch.stimmen), desc(wunsch.erstelltAm));
  const wuensche: WunschZeile[] = roh.map(({ w, thema, aufgabeNummer }) => ({
    id: w.id, text: w.text, rolle: w.rolle, quelle: w.quelle, stimmen: w.stimmen, status: w.status, themaId: w.themaId, themaTitel: thema ?? null,
    aufgabeId: darfAufgaben ? w.aufgabeId : null, aufgabeNummer: darfAufgaben ? (aufgabeNummer ?? null) : null, begruendung: w.begruendung,
    liveAm: w.liveAm?.toISOString() ?? null, liveGemeldetAm: w.liveGemeldetAm?.toISOString() ?? null, erstelltAm: w.erstelltAm.toISOString(),
    kannBenachrichtigen: kannBenachrichtigen(w), beispiel: Boolean(w.externId?.startsWith(BEISPIEL_PRAEFIX)),
  }));
  const offen = wuensche.filter((w) => (OFFENE_WUNSCH_STATUS as string[]).includes(w.status));
  const zuletztLive = wuensche.filter((w) => w.status === "live").sort((a, b) => (b.liveAm ?? "").localeCompare(a.liveAm ?? "")).slice(0, 5);
  const neu = offen.filter((w) => w.status === "neu").length;
  return {
    heute, themen: themaZeilen, wuensche, zuletztLive, personen: darf(z, "roadmap", "schreiben") ? await personenMitRecht("roadmap", "schreiben", jetzt) : [],
    zeitraeume: naechsteZeitraeume(heute), darfSchreiben: darf(z, "roadmap", "schreiben"), darfAufgaben, preppedVerbunden: preppedEingerichtet(),
    hatBeispiele: wuensche.some((w) => w.beispiel), satz: wuenscheSatz(offen.length, neu), offen: offen.length, neu,
  };
}
