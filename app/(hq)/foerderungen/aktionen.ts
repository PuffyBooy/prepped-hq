"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  antragAendernEingabe, antragNeuEingabe, antragStatusEingabe, fristAendernEingabe, fristNeuEingabe, idEingabe,
} from "@/lib/fristen-schemas";
import type { AntragStatus } from "@/lib/fristen-regeln";
import type { SeitenDaten } from "@/lib/fristen-typen";
import { datenLesen } from "@/lib/fristen/lesen";
import {
  antragAendern, antragAnlegen, antragLoeschen, antragStatusSetzen, fristAendern, fristAnlegen, fristLoeschen, ideeVerwerfen,
} from "@/lib/fristen/schreiben";
import { Eingabefehler } from "@/lib/team/fehler";
import { aktionsZugriff } from "@/lib/sitzung";

/**
 * Server-Actions von Förderungen & Fristen. Jede holt zuerst die angemeldete Person (`aktionsZugriff`) und gibt sie an
 * lib/fristen/*, das Recht prüft und ins Protokoll schreibt. Eingaben werden mit zod geprüft; Fehler kommen als deutscher Text.
 */

type Pruefer<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } };

function lesen<T>(schema: Pruefer<T>, roh: unknown): T {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
}

export async function datenLadenAktion(): Promise<Ergebnis<{ daten: SeitenDaten }>> {
  return sicher(async () => ({ daten: await datenLesen(await aktionsZugriff()) }));
}

export async function antragAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => antragAnlegen(await aktionsZugriff(), lesen(antragNeuEingabe, roh)));
}

export async function antragStatusAktion(roh: unknown): Promise<Ergebnis<{ von: AntragStatus }>> {
  return sicher(async () => {
    const p = lesen(antragStatusEingabe, roh);
    return antragStatusSetzen(await aktionsZugriff(), p.id, p.status);
  });
}

export async function antragAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(antragAendernEingabe, roh);
    await antragAendern(await aktionsZugriff(), id, felder);
  });
}

export async function ideeVerwerfenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => ideeVerwerfen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function antragLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => antragLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function fristAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => fristAnlegen(await aktionsZugriff(), lesen(fristNeuEingabe, roh)));
}

export async function fristAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(fristAendernEingabe, roh);
    await fristAendern(await aktionsZugriff(), id, felder);
  });
}

export async function fristLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => fristLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}
