"use server";

import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { alleAlsGelesen, alsGelesen, benachrichtigungenLesen, ungelesenZahl } from "@/lib/benachrichtigungen";
import { aktionsZugriff } from "@/lib/sitzung";

/**
 * Server-Actions für die Glocke. Jede läuft nur für die angemeldete Person und fasst nur DEREN Benachrichtigungen an
 * (lib/benachrichtigungen.ts hat `konto_id` immer in der Bedingung).
 */

export type GlockeStand = {
  ungelesen: number;
  liste: { id: string; art: string; text: string; link: string | null; gelesen: boolean; erstelltAm: string }[];
};

export async function glockeLaden(): Promise<Ergebnis<GlockeStand>> {
  return sicher(async () => {
    const zg = await aktionsZugriff();
    const [liste, ungelesen] = await Promise.all([benachrichtigungenLesen(zg.konto.id), ungelesenZahl(zg.konto.id)]);
    return { ungelesen, liste: liste.map((b) => ({ ...b, erstelltAm: b.erstelltAm.toISOString() })) };
  });
}

export async function alleGelesenAktion(): Promise<Ergebnis> {
  return sicher(async () => {
    await alleAlsGelesen((await aktionsZugriff()).konto.id);
  });
}

export async function einzelnGelesenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = z.object({ id: z.string().uuid() }).parse(roh);
    await alsGelesen((await aktionsZugriff()).konto.id, [p.id]);
  });
}
