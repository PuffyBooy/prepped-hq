import "server-only";
import { umfragenLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { umfragenSchema, type PreppedUmfrage } from "@/lib/prepped-vertrag";
import { hinweisVon } from "@/lib/quelle-hinweis";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { ruecklauf, umfragenSatz } from "@/lib/umfragen-regeln";
import { mitSpeicher, type Quelle } from "@/lib/zahlen/speicher";

/**
 * Umfragen lesen. Recht „Umfragen“ (lesen). Umfragen und Antworten bleiben in Prepped (anonym, ab 14, nur mit Zustimmung). Die Ergebnisse
 * sind Summen; Freitext-Antworten bekommen NUR Rollen mit dem Recht „Umfragen“ voll, allen anderen entfernt der Server sie, bevor die Seite
 * entsteht (nicht erst im Browser ausblenden).
 */

export const UMFRAGEN_SCHLUESSEL = "umfragen";
const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });

export type UmfrageZeile = PreppedUmfrage & { ruecklauf: number | null };
export type UmfragenSeite = { quelle: Quelle<null>; umfragen: UmfrageZeile[]; darfSchreiben: boolean; freitextSichtbar: boolean; satz: string };

export function freitextEntfernen(u: PreppedUmfrage): PreppedUmfrage {
  return { ...u, fragen: u.fragen.map((f) => (f.ergebnis.typ === "freitext" ? { ...f, ergebnis: { ...f.ergebnis, antworten: [] } } : f)) };
}

export async function umfragenSeite(z: Zugriff, opt: { jetzt?: Date } = {}): Promise<UmfragenSeite> {
  pruefe(z, "umfragen", "lesen");
  const darfSchreiben = darf(z, "umfragen", "schreiben");
  const q = await mitSpeicher(UMFRAGEN_SCHLUESSEL, umfragenSchema, () => umfragenLesen(wer(z)), { maxAlterMs: 60_000, jetzt: opt.jetzt });
  const roh = q.zustand === "ok" || q.zustand === "veraltet" ? q.daten.umfragen : [];
  const umfragen = roh.map((u) => ({ ...(darfSchreiben ? u : freitextEntfernen(u)), ruecklauf: ruecklauf(u) }));
  const laufend = umfragen.filter((u) => u.status === "aktiv");
  return {
    quelle: hinweisVon(q), umfragen, darfSchreiben, freitextSichtbar: darfSchreiben,
    satz: q.zustand === "ok" || q.zustand === "veraltet" ? umfragenSatz(laufend.length, laufend.reduce((s, u) => s + u.antworten, 0)) : "Hier legst du kurze, anonyme Umfragen an.",
  };
}
