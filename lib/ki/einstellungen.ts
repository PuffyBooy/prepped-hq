import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, kiPerson, kiRecht } from "@/lib/db/schema";
import { wirksameStufe, type Stufe } from "@/lib/rechte-regeln";
import type { Zugriff } from "@/lib/rechte";
import { ausListe, istKi, istKiStufe, istWerDarf, KI_BEREICHE, KIS, kiStufeFuer, type KiArt, type KiStufe, type WerDarf } from "./regeln";

/**
 * Einstellungen und Rechte für KIs lesen: Wer darf verbinden, welche KIs sind erlaubt (Owner), Rechte je Rolle (`ki_recht`),
 * eigene Einschränkungen und „Zugang entzogen“ je Person (`ki_person`).
 */

export async function werDarfLesen(): Promise<WerDarf> {
  const [e] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, "ki_wer"));
  return istWerDarf(e?.w) ? e.w : "intern";
}

export async function erlaubteKisLesen(): Promise<KiArt[]> {
  const [e] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, "ki_erlaubt"));
  if (Array.isArray(e?.w)) return (e.w as unknown[]).filter(istKi);
  return [...KIS];
}

export async function einstellungSetzen(schluessel: string, wert: unknown): Promise<void> {
  await db().insert(einstellung).values({ schluessel, wertJson: wert }).onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: wert, geaendertAm: new Date() } });
}

export type PersonKi = { entzogen: boolean; aus: string[] };

export async function personLesen(kontoId: string): Promise<PersonKi> {
  const [p] = await db().select().from(kiPerson).where(eq(kiPerson.kontoId, kontoId));
  return { entzogen: p?.entzogen ?? false, aus: ausListe(p?.ausJson) };
}

/** `ki_recht` einer Rolle (Bereich → Stufe); fehlt ein Bereich, gilt der Standard */
export async function kiRechteDerRolle(rolleId: string): Promise<Partial<Record<string, KiStufe>>> {
  const zeilen = await db().select({ bereich: kiRecht.bereich, stufe: kiRecht.stufe }).from(kiRecht).where(eq(kiRecht.rolleId, rolleId));
  const r: Partial<Record<string, KiStufe>> = {};
  for (const z of zeilen) if (istKiStufe(z.stufe)) r[z.bereich] = z.stufe;
  return r;
}

export async function kiRechteFuerRollen(rolleIds: string[]): Promise<Map<string, Partial<Record<string, KiStufe>>>> {
  const karte = new Map<string, Partial<Record<string, KiStufe>>>();
  if (rolleIds.length === 0) return karte;
  const zeilen = await db().select().from(kiRecht).where(inArray(kiRecht.rolleId, rolleIds));
  for (const z of zeilen) {
    if (!istKiStufe(z.stufe)) continue;
    const m = karte.get(z.rolleId) ?? {};
    m[z.bereich] = z.stufe;
    karte.set(z.rolleId, m);
  }
  return karte;
}

/** Stufe der KI einer Person je Bereich: Rolle ∩ `ki_recht` ∩ eigene Einschränkung (lib/ki/regeln.ts) */
export async function kiStufen(z: Zugriff): Promise<Record<string, KiStufe>> {
  const ki = z.konto.rolleId ? await kiRechteDerRolle(z.konto.rolleId) : {};
  const person = await personLesen(z.konto.id);
  const ergebnis: Record<string, KiStufe> = {};
  for (const b of KI_BEREICHE) {
    ergebnis[b.bereich] = kiStufeFuer({
      bereich: b.bereich, rolleSchluessel: z.konto.rolleSchluessel, rolleStufe: wirksameStufe(z.lage, b.bereich) as Stufe,
      kiRecht: ki[b.bereich], aus: person.aus,
    });
  }
  return ergebnis;
}
