import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { zahlenGrenze } from "@/lib/db/schema";
import { kennzahlenLesen, kiKostenLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { einbettungenVon, type Einbettung } from "./einbettung";
import { posthogLesen, type PosthogDaten } from "@/lib/integrationen/posthog";
import { sentryTop5, type SentryProblem } from "@/lib/integrationen/sentry";
import { kennzahlenSchema, kiKostenSchema, ZEITRAEUME, type Kennzahlen, type KiKosten, type Zeitraum } from "@/lib/prepped-vertrag";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { BUDGET_STANDARD, GRENZE } from "@/lib/zahlen-regeln";
import { mitSpeicher, type Quelle } from "./speicher";

/**
 * Daten der Seite „Zahlen“. Recht „Zahlen“ (lesen); die Seite zeigt nur Summen, nie Personen. Jede Quelle (Prepped, Sentry,
 * PostHog) hat ihren eigenen Zustand: Fällt eine aus, bleiben die anderen sichtbar.
 */

export const sentryProblemSchema = z.array(z.object({ id: z.string(), titel: z.string(), ort: z.string(), anzahl: z.number(), zuletzt: z.string().nullable(), projekt: z.string(), link: z.string().nullable() }));
export const posthogSchema = z.object({
  trichter: z.array(z.object({ ereignis: z.string(), name: z.string(), personen: z.number() })),
  kohorten: z.array(z.object({ woche: z.string(), n: z.number(), w1: z.number(), w4: z.number() })),
});

export type Grenzen = { wochenbudget: number; warnschwelle: number; tageslimits: Record<string, number> };

export type ZahlenDaten = {
  zeitraum: Zeitraum;
  darfSchreiben: boolean;
  darfAufgabe: boolean;
  kennzahlen: Quelle<Kennzahlen>;
  ki: Quelle<KiKosten>;
  sentry: Quelle<SentryProblem[]>;
  posthog: Quelle<PosthogDaten>;
  einbettungen: Einbettung[];
  grenzen: Grenzen;
};

export const zeitraumVon = (roh: unknown): Zeitraum => {
  const n = Number(roh);
  return (ZEITRAEUME as readonly number[]).includes(n) ? (n as Zeitraum) : 30;
};

export async function grenzenLesen(): Promise<Grenzen> {
  const zeilen = await db().select({ schluessel: zahlenGrenze.schluessel, wert: zahlenGrenze.wert }).from(zahlenGrenze);
  const g: Grenzen = { wochenbudget: BUDGET_STANDARD.wochenbudget, warnschwelle: BUDGET_STANDARD.warnschwelle, tageslimits: {} };
  for (const z of zeilen) {
    if (z.schluessel === GRENZE.budget) g.wochenbudget = z.wert;
    else if (z.schluessel === GRENZE.warn) g.warnschwelle = z.wert;
    else if (z.schluessel.startsWith("ki_tageslimit:")) g.tageslimits[z.schluessel.slice("ki_tageslimit:".length)] = z.wert;
  }
  return g;
}

const handelnder = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });

export async function zahlenDaten(z: Zugriff, tage: Zeitraum, erzwingen = false): Promise<ZahlenDaten> {
  pruefe(z, "zahlen", "lesen");
  const wer = handelnder(z);
  const [kennzahlen, ki, sentry, posthog, grenzen] = await Promise.all([
    mitSpeicher(`kennzahlen:${tage}`, kennzahlenSchema, () => kennzahlenLesen(tage, wer), { erzwingen }),
    mitSpeicher("ki-kosten", kiKostenSchema, () => kiKostenLesen(wer), { erzwingen }),
    mitSpeicher("sentry", sentryProblemSchema, () => sentryTop5(), { erzwingen }),
    mitSpeicher(`posthog:${tage}`, posthogSchema, () => posthogLesen(tage), { erzwingen, maxAlterMs: 15 * 60_000 }),
    grenzenLesen(),
  ]);
  return { zeitraum: tage, darfSchreiben: darf(z, "zahlen", "schreiben"), darfAufgabe: darf(z, "aufgaben", "schreiben") && z.konto.rolleSchluessel !== "extern", kennzahlen, ki, sentry, posthog, einbettungen: einbettungenVon(process.env.POSTHOG_EMBED_URLS, process.env.POSTHOG_URL), grenzen };
}
