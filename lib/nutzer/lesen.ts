import "server-only";
import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/lib/db";
import { notfallEinsicht, protokoll } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { installationBedingung } from "@/lib/protokoll";
import { datenschutzLesen, kontenLesen, kontoLesen, type Handelnder, type PreppedAntwort } from "@/lib/integrationen/prepped";
import type { Datenschutz, KontoDetail, Konten } from "@/lib/prepped-vertrag";
import { kontenFilterEingabe } from "@/lib/nutzer-schemas";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { einsichtAktiv, KONTO_AKTIONEN, kontoAktionErlaubt, type KontoAktion } from "@/lib/zahlen-regeln";
import { dsgvoAbgleichen, type DsgvoZeile } from "./datenschutz";

/**
 * Daten für Prepped-Nutzer. JEDE Funktion prüft zuerst das Recht „Nutzer“ (lesen) am Server: Die Rolle Social Media hat es nicht und
 * bekommt hier nie eine Konto-Zeile, auch nicht über eine Server-Action. Gelesen wird live von Prepped, es wird nichts davon
 * gespeichert (das HQ hält nur IDs als Verweis). Inhalte (Lernseiten, Tutor-Chats, Uploads) kennt die Schnittstelle gar nicht.
 */

const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });

export type KontenSeite = { antwort: PreppedAntwort<Konten>; darfSchreiben: boolean };

export async function kontenSeite(z: Zugriff, roh: unknown): Promise<KontenSeite> {
  pruefe(z, "nutzer", "lesen");
  const f = kontenFilterEingabe.parse(roh ?? {});
  return { antwort: await kontenLesen(f, wer(z)), darfSchreiben: darf(z, "nutzer", "schreiben") };
}

export type EinsichtZeile = { id: string; kontoNummer: string; grund: string; vonName: string; gestartetAm: string; bis: string; beendetAm: string | null; aktiv: boolean; adminPfad: string | null };
export type ProtokollZeile = { id: string; wer: string; was: string; zeit: string };

export type KontoPanel = {
  antwort: PreppedAntwort<KontoDetail>;
  /** welche Aktionen diese Person bei diesem Konto auslösen darf (Knöpfe; am Server wird jede Aktion nochmal geprüft) */
  aktionen: KontoAktion[];
  istOwner: boolean;
  /** nur der Owner sieht die Einsichten und kann sie anfragen */
  einsichten: EinsichtZeile[];
  aktiveEinsicht: EinsichtZeile | null;
  protokoll: ProtokollZeile[];
};

export const einsichtZeile = (e: typeof notfallEinsicht.$inferSelect, jetzt: Date): EinsichtZeile => ({
  id: e.id, kontoNummer: e.kontoNummer, grund: e.grund, vonName: e.vonName, gestartetAm: e.gestartetAm.toISOString(), bis: e.bis.toISOString(),
  beendetAm: e.beendetAm?.toISOString() ?? null, aktiv: einsichtAktiv(e, jetzt), adminPfad: e.adminPfad,
});

export async function kontoPanel(z: Zugriff, kontoId: string, jetzt: Date = new Date()): Promise<KontoPanel> {
  pruefe(z, "nutzer", "lesen");
  const antwort = await kontoLesen(kontoId, wer(z));
  const darfSchreiben = darf(z, "nutzer", "schreiben");
  const aktionen = KONTO_AKTIONEN.filter((a) => kontoAktionErlaubt(a, z.istOwner, darfSchreiben));
  let einsichten: EinsichtZeile[] = [];
  let aktive: EinsichtZeile | null = null;
  let log: ProtokollZeile[] = [];
  if (antwort.zustand === "ok") {
    if (z.istOwner) {
      const zeilen = await db().select().from(notfallEinsicht).where(and(eq(notfallEinsicht.installation, aktiveInstallation()), eq(notfallEinsicht.preppedKontoRef, kontoId))).orderBy(desc(notfallEinsicht.gestartetAm)).limit(10);
      einsichten = zeilen.map((e) => einsichtZeile(e, jetzt));
      aktive = einsichten.find((e) => e.aktiv) ?? null;
    }
    // Protokoll dieses Kontos: Einträge der Art „prepped“, deren Ziel die Konto-Nummer nennt (Nummer, nie Namen)
    const nummer = antwort.daten.nummer;
    const l = await db().select({ id: protokoll.id, wer: protokoll.werName, was: protokoll.was, zeit: protokoll.zeit }).from(protokoll)
      .where(and(eq(protokoll.art, "prepped"), ilike(protokoll.ziel, `%Konto ${nummer.replace(/[%_\\]/g, "\\$&")}%`), installationBedingung())).orderBy(desc(protokoll.zeit)).limit(10);
    log = l.map((p) => ({ id: p.id, wer: p.wer, was: p.was, zeit: p.zeit.toISOString() }));
  }
  return { antwort, aktionen, istOwner: z.istOwner, einsichten, aktiveEinsicht: aktive, protokoll: log };
}

export type DatenschutzSeite = { antwort: PreppedAntwort<Datenschutz>; zeilen: DsgvoZeile[]; darfSchreiben: boolean };

export async function datenschutzSeite(z: Zugriff, jetzt: Date = new Date()): Promise<DatenschutzSeite> {
  pruefe(z, "nutzer", "lesen");
  const antwort = await datenschutzLesen(wer(z));
  const zeilen = antwort.zustand === "ok" ? await dsgvoAbgleichen(antwort.daten, jetzt) : [];
  return { antwort, zeilen, darfSchreiben: darf(z, "nutzer", "schreiben") };
}
