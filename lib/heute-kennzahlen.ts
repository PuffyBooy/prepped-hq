import "server-only";
import { kennzahlenLesen, kiKostenLesen } from "@/lib/integrationen/prepped";
import { sentryTop5, type SentryProblem } from "@/lib/integrationen/sentry";
import { kennzahlenSchema, kiKostenSchema, type Kennzahlen, type KiKosten } from "@/lib/prepped-vertrag";
import { gespraecheLesen } from "@/lib/postfach/lesen";
import { darf, type Zugriff } from "@/lib/rechte";
import { mitSpeicher, type Quelle } from "@/lib/zahlen/speicher";
import { sentryProblemSchema } from "@/lib/zahlen/lesen";

/**
 * Kennzahlen-Leiste „Prepped gerade“ auf Heute (Etappe 6). Nur Summen. Recht „Zahlen“ (lesen) nötig, sonst gibt es die Leiste nicht.
 * Für Heute gilt ein kurzes Zeitlimit (2 Sekunden): Heute darf nie an Prepped hängen bleiben. Normalerweise kommen die Zahlen ohnehin aus
 * dem Zwischenspeicher, den der Worker alle 5 Minuten auffrischt.
 */
export type HeuteZeitraum = 7 | 30 | 90;
export const HEUTE_ZEITRAEUME: readonly HeuteZeitraum[] = [7, 30, 90];
export const heuteZeitraumVon = (roh: unknown): HeuteZeitraum => (HEUTE_ZEITRAEUME as readonly number[]).includes(Number(roh)) ? (Number(roh) as HeuteZeitraum) : 7;

export type HeuteKennzahlen = {
  zeitraum: HeuteZeitraum;
  kennzahlen: Quelle<Kennzahlen>;
  ki: Quelle<KiKosten>;
  sentry: Quelle<SentryProblem[]>;
  offeneMails: number | null;
};

const LIMIT = 2_000;

export async function heuteKennzahlen(z: Zugriff, zeitraum: HeuteZeitraum): Promise<HeuteKennzahlen | null> {
  if (!darf(z, "zahlen", "lesen")) return null;
  const wer = { id: z.konto.id, rolle: z.konto.rolleName };
  const [kennzahlen, ki, sentry, mails] = await Promise.all([
    mitSpeicher(`kennzahlen:${zeitraum}`, kennzahlenSchema, () => kennzahlenLesen(zeitraum, wer, LIMIT)),
    mitSpeicher("ki-kosten", kiKostenSchema, () => kiKostenLesen(wer, LIMIT)),
    mitSpeicher("sentry", sentryProblemSchema, () => sentryTop5(process.env, LIMIT)),
    darf(z, "postfach", "lesen") ? gespraecheLesen(z).catch(() => null) : Promise.resolve(null),
  ]);
  return { zeitraum, kennzahlen, ki, sentry, offeneMails: mails ? mails.filter((g) => g.status !== "erledigt").length : null };
}
