"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  aendernEingabe, anlegenEingabe, idEingabe, kanalEingabe, kommentarEingabe, nachrichtenEingabe, projektEingabe, statusEingabe, zeileEingabe,
} from "@/lib/aufgaben-schemas";
import type { AufgabeDetail, AufgabeKarte, ListeDaten } from "@/lib/aufgaben-typen";
import { feldAendern, loeschen, projektAnlegen } from "@/lib/aufgaben/aendern";
import { ausNachricht, proKanal, zuNachrichten } from "@/lib/aufgaben/chat";
import { alleAlsGesehenMarkieren, alsGesehenMarkieren, detailLesen, listeLesen } from "@/lib/aufgaben/lesen";
import { anlegen, kommentieren, statusSetzen } from "@/lib/aufgaben/schreiben";
import { ausZeile } from "@/lib/aufgaben/zeile";
import type { Status } from "@/lib/aufgaben-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { aktionsZugriff } from "@/lib/sitzung";

/**
 * Server-Actions der Aufgaben. Jede holt zuerst die angemeldete Person (`aktionsZugriff`) und gibt sie an lib/aufgaben/*,
 * das Recht und Sichtbarkeit selbst prüft. Eingaben werden mit zod geprüft; Fehler kommen als deutscher Text zurück.
 */

type Pruefer<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } };

function lesen<T>(schema: Pruefer<T>, roh: unknown): T {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
}

export async function listeLadenAktion(): Promise<Ergebnis<{ liste: ListeDaten }>> {
  return sicher(async () => ({ liste: await listeLesen(await aktionsZugriff()) }));
}

export async function detailLadenAktion(roh: unknown): Promise<Ergebnis<{ detail: AufgabeDetail }>> {
  return sicher(async () => ({ detail: await detailLesen(await aktionsZugriff(), lesen(idEingabe, roh).id) }));
}

export async function gesehenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => alsGesehenMarkieren(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function alleGesehenAktion(): Promise<Ergebnis> {
  return sicher(async () => alleAlsGesehenMarkieren(await aktionsZugriff()));
}

export async function zeileAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string; nummer: number }>> {
  return sicher(async () => ausZeile(await aktionsZugriff(), lesen(zeileEingabe, roh)));
}

export async function anlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string; nummer: number }>> {
  return sicher(async () => {
    const p = lesen(anlegenEingabe, roh);
    return anlegen(await aktionsZugriff(), { ...p, prio: p.prio as never, status: p.status as Status | undefined });
  });
}

export async function statusAktion(roh: unknown): Promise<Ergebnis<{ von: Status }>> {
  return sicher(async () => {
    const p = lesen(statusEingabe, roh);
    return statusSetzen(await aktionsZugriff(), p.id, p.status as Status);
  });
}

export async function aendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(aendernEingabe, roh);
    await feldAendern(await aktionsZugriff(), id, { ...felder, prio: felder.prio as never });
  });
}

export async function kommentarAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(kommentarEingabe, roh);
    await kommentieren(await aktionsZugriff(), p.id, p.text);
  });
}

export async function loeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => loeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function projektAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => projektAnlegen(await aktionsZugriff(), lesen(projektEingabe, roh).name));
}

export async function ausNachrichtAktion(roh: unknown): Promise<Ergebnis<{ id: string; nummer: number; schonDa: boolean }>> {
  return sicher(async () => ausNachricht(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function zuNachrichtenAktion(roh: unknown): Promise<Ergebnis<{ aufgaben: Record<string, { id: string; nummer: number; status: string }> }>> {
  return sicher(async () => {
    const p = lesen(nachrichtenEingabe, roh);
    return { aufgaben: await zuNachrichten(await aktionsZugriff(), p.ids) };
  });
}

export async function proKanalAktion(roh: unknown): Promise<Ergebnis<{ aufgaben: AufgabeKarte[]; heute: string; darfAendern: boolean }>> {
  return sicher(async () => proKanal(await aktionsZugriff(), lesen(kanalEingabe, roh).kanalId));
}
