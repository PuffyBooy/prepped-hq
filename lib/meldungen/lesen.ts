import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { kennzahlSpeicher, konto, meldungBearbeitung } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { meldungenLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { fristStand, fristText, meldungenSortieren, meldungenSatz, seitText, type FristStufe } from "@/lib/meldungen-regeln";
import { personenMitRecht } from "@/lib/personen";
import type { PersonAuswahl } from "@/lib/postfach-typen";
import { meldungenSchema, type Meldung } from "@/lib/prepped-vertrag";
import { hinweisVon } from "@/lib/quelle-hinweis";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { mitSpeicher, speicherSchluessel, type Quelle } from "@/lib/zahlen/speicher";

/**
 * Meldungen & Moderation. Die Meldungen selbst bleiben in Prepped und werden hier gelesen (Zwischenspeicher höchstens 30 Sekunden alt);
 * das HQ speichert dazu nur „wer hat es übernommen / wie wurde entschieden“ (Tabelle `meldung_bearbeitung`). Die Liste enthält NIE einen
 * Inhalt (der Vertrag hat kein Feld dafür). Lesen setzt das Recht „Meldungen“ voraus.
 */

export const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });
export const MELDUNGEN_SCHLUESSEL = "meldungen";
export const MELDUNGEN_FRISCH_MS = 30_000;

export type MeldungZeile = Meldung & {
  zustId: string | null;
  zustName: string | null;
  uebernommenAm: string | null;
  /** Entscheidung im HQ (auch wenn Prepped die Meldung schon als „entschieden“ führt) */
  entscheidung: string | null;
  entschiedenAm: string | null;
  fristStufe: FristStufe;
  fristText: string;
  restMin: number;
  /** „5 Std“, serverseitig gerechnet (kein Unterschied zwischen Server und Browser) */
  seit: string;
};

export type MeldungenSeite = {
  quelle: Quelle<null>;
  zeilen: MeldungZeile[];
  satz: string;
  personen: PersonAuswahl[];
  darfSchreiben: boolean;
  istOwner: boolean;
};

export async function meldungenSeite(z: Zugriff, opt: { erzwingen?: boolean; jetzt?: Date } = {}): Promise<MeldungenSeite> {
  pruefe(z, "meldungen", "lesen");
  const jetzt = opt.jetzt ?? new Date();
  const q = await mitSpeicher(MELDUNGEN_SCHLUESSEL, meldungenSchema, () => meldungenLesen(wer(z)), { maxAlterMs: MELDUNGEN_FRISCH_MS, erzwingen: opt.erzwingen, jetzt });
  const liste = q.zustand === "ok" || q.zustand === "veraltet" ? q.daten.meldungen : [];
  const bearb = liste.length > 0 ? await db().select({ b: meldungBearbeitung, zustName: konto.name }).from(meldungBearbeitung).leftJoin(konto, eq(konto.id, meldungBearbeitung.zustId)).where(and(eq(meldungBearbeitung.installation, aktiveInstallation()), inArray(meldungBearbeitung.preppedMeldungRef, liste.map((m) => m.id)))) : [];
  const nachRef = new Map(bearb.map((r) => [r.b.preppedMeldungRef, r]));
  const zeilen: MeldungZeile[] = meldungenSortieren(liste).map((m) => {
    const r = nachRef.get(m.id);
    const entschieden = m.status === "entschieden" || Boolean(r?.b.entscheidung);
    const f = fristStand(m.gemeldetAm, entschieden, jetzt);
    return {
      ...m, zustId: r?.b.zustId ?? null, zustName: r?.zustName ?? null, uebernommenAm: r?.b.uebernommenAm?.toISOString() ?? null,
      entscheidung: r?.b.entscheidung ?? null, entschiedenAm: r?.b.entschiedenAm?.toISOString() ?? null,
      fristStufe: f.stufe, fristText: fristText(f), restMin: f.restMin, seit: seitText(m.gemeldetAm, jetzt),
    };
  });
  const offen = zeilen.filter((m) => m.fristStufe !== "erledigt");
  const aelteste = offen.length ? Math.max(...offen.map((m) => Math.floor((jetzt.getTime() - new Date(m.gemeldetAm).getTime()) / 60_000))) : null;
  return {
    quelle: hinweisVon(q), zeilen, satz: q.zustand === "ok" || q.zustand === "veraltet" ? meldungenSatz(offen.length, aelteste) : "Hier entscheidest du über gemeldete Inhalte.",
    personen: darf(z, "meldungen", "schreiben") ? await personenMitRecht("meldungen", "schreiben", jetzt) : [], darfSchreiben: darf(z, "meldungen", "schreiben"), istOwner: z.istOwner,
  };
}

/** Eine Meldung aus dem Zwischenspeicher (für „Übernehmen“ und „Inhalt ansehen“, die keinen neuen Aufruf brauchen) */
export async function meldungAusSpeicher(ref: string): Promise<Meldung | null> {
  const [r] = await db().select({ w: kennzahlSpeicher.wertJson, beispiel: kennzahlSpeicher.beispiel }).from(kennzahlSpeicher).where(eq(kennzahlSpeicher.schluessel, speicherSchluessel(MELDUNGEN_SCHLUESSEL)));
  if (!r || r.beispiel) return null;
  try {
    const p = meldungenSchema.safeParse(JSON.parse(r.w));
    return p.success ? (p.data.meldungen.find((m) => m.id === ref) ?? null) : null;
  } catch { return null; }
}
