import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { berichtAbschnitte, berichtKurzfassung, berichtMarkdown, berichtSatz, istAbschnitt } from "@/lib/bericht-regeln";
import { berichtDatenSchema } from "@/lib/bericht-schemas";
import type { BerichtDetail, BerichtListe, BerichtPerson, BerichtSeitenDaten, BerichtStatus } from "@/lib/bericht-typen";
import { db } from "@/lib/db";
import { kanal, konto, wochenbericht } from "@/lib/db/schema";
import { personenMitRecht } from "@/lib/personen";
import { darf, KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { berichtEinstellungen } from "./einstellungen";
import { berichtMail } from "./versand";
import { KEIN_BERICHT, lesenPruefen } from "./zugriff";

const MAX_BERICHTE = 40;

export const statusVon = (s: string): BerichtStatus => (s === "geprueft" || s === "gesendet" ? s : "entwurf");

/** Eine Zeile aus der Datenbank als Detail (Daten werden gegen das Schema geprüft, nicht blind vertraut) */
export function detailVon(r: typeof wochenbericht.$inferSelect): BerichtDetail {
  let roh: unknown = null;
  try { roh = JSON.parse(r.zahlenJson); } catch { /* unten */ }
  const p = berichtDatenSchema.safeParse(roh);
  if (!p.success) throw new Error("Die gespeicherten Daten des Berichts sind unbrauchbar.");
  let aus: unknown = [];
  try { aus = JSON.parse(r.ausgeblendetJson); } catch { /* leer */ }
  const ausgeblendet = Array.isArray(aus) ? aus.filter(istAbschnitt) : [];
  const daten = p.data;
  return {
    id: r.id, titel: r.titel, status: statusVon(r.status), von: r.von, bis: r.bis, erstelltAm: r.erstelltAm.toISOString(), kommentar: r.kommentar, ausgeblendet,
    abschnitte: berichtAbschnitte(daten), kurz: berichtKurzfassung(daten), markdown: berichtMarkdown(r.titel, daten, ausgeblendet, r.kommentar),
    geprueftAm: r.geprueftAm?.toISOString() ?? null, mailAm: r.mailAm?.toISOString() ?? null, mailAnzahl: r.mailAnzahl, chatAm: r.chatAm?.toISOString() ?? null,
    beispiel: r.beispiel, daten,
  };
}

export async function berichtHolen(id: string) {
  const [r] = await db().select().from(wochenbericht).where(eq(wochenbericht.id, id));
  if (!r) throw new KeinZugriffFehler(KEIN_BERICHT);
  return r;
}

/** #general (Standard-Kanal), wenn es ihn gibt und er nicht archiviert ist */
export async function generalKanal(): Promise<{ id: string } | null> {
  const [k] = await db().select({ id: kanal.id }).from(kanal).where(and(eq(kanal.standard, "general"), eq(kanal.archiviert, false)));
  return k ?? null;
}

/** Wer die Mail bekommt: Teammitglieder mit Recht „Wochenbericht“ (lesen), gewählt in den Einstellungen (ohne Auswahl alle) */
export async function empfaengerListe(jetzt: Date = new Date()): Promise<{ id: string; name: string; email: string }[]> {
  const [einst, personen] = await Promise.all([berichtEinstellungen(), personenMitRecht("bericht", "lesen", jetzt)]);
  const gewaehlt = einst.empfaengerIds;
  const ids = personen.filter((p) => !gewaehlt || gewaehlt.includes(p.id)).map((p) => p.id);
  if (ids.length === 0) return [];
  const zeilen = await db().select({ id: konto.id, name: konto.name, email: konto.email }).from(konto);
  return zeilen.filter((k) => ids.includes(k.id));
}

/** Daten der Seite „Wochenbericht“. Recht „Wochenbericht“ (lesen), keine externen Konten. `id` wählt einen Bericht, sonst der neueste. */
export async function berichtSeite(z: Zugriff, opt: { id?: string | null } = {}): Promise<BerichtSeitenDaten> {
  lesenPruefen(z);
  const zeilen = await db().select().from(wochenbericht).orderBy(desc(wochenbericht.jahr), desc(wochenbericht.kw)).limit(MAX_BERICHTE);
  const berichte: BerichtListe[] = zeilen.map((r) => ({ id: r.id, titel: r.titel, kw: r.kw, jahr: r.jahr, status: statusVon(r.status), beispiel: r.beispiel }));
  const gewaehlt = zeilen.find((r) => r.id === opt.id) ?? zeilen[0] ?? null;
  const aktuell = gewaehlt ? detailVon(gewaehlt) : null;
  const darfSchreiben = darf(z, "bericht", "schreiben");
  const personen: BerichtPerson[] = darfSchreiben ? (await personenMitRecht("bericht", "lesen")).map((p) => ({ id: p.id, name: p.name })) : [];
  return {
    satz: berichtSatz(aktuell?.status ?? null, aktuell?.titel ?? null),
    berichte, aktuell, darfSchreiben, darfSenden: darfSchreiben && z.istOwner,
    mailVerbunden: berichtMail().verbunden(),
    generalDa: (await generalKanal()) !== null,
    einstellungen: darfSchreiben ? await berichtEinstellungen() : null,
    personen,
    empfaengerZahl: (await empfaengerListe()).length,
  };
}
