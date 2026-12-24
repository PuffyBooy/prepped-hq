"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  adresseNeuEingabe, aendernEingabe, antwortEingabe, aufgabeEingabe, idEingabe, notizEingabe, sammelEingabe, signaturHolenEingabe,
  signaturNeuEingabe, vorlageAendernEingabe, vorlageEingabe, zugriffEingabe,
} from "@/lib/postfach-schemas";
import type { GespraechDetail, SeitenDaten } from "@/lib/postfach-typen";
import { adresseAnlegen, adresseLoeschen, eigeneSignaturAendern, einrichtungErneut, geraeteHilfe, signaturHolen, signaturNeu, zugriffSetzen, type AnlegenErgebnis } from "@/lib/postfach/adressen";
import { datenLesen, gespraechDetail } from "@/lib/postfach/lesen";
import { alsAufgabe, antworten, eskalieren, gespraechAendern, gespraechLoeschen, nachrichtLoeschen, notizSchreiben, sammelAendern } from "@/lib/postfach/schreiben";
import { vorlageAendern, vorlageAnlegen, vorlageLoeschen } from "@/lib/postfach/vorlagen";
import { aktionsZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";

/**
 * Server-Actions des Postfachs. Jede holt zuerst die angemeldete Person (`aktionsZugriff`) und gibt sie an lib/postfach/*, das
 * Recht und Sichtbarkeit prüft und ins Protokoll schreibt. Eingaben werden mit zod geprüft; Fehler kommen als deutscher Text.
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

export async function gespraechLadenAktion(roh: unknown): Promise<Ergebnis<{ detail: GespraechDetail }>> {
  return sicher(async () => ({ detail: await gespraechDetail(await aktionsZugriff(), lesen(idEingabe, roh).id) }));
}

export async function gespraechAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(aendernEingabe, roh);
    await gespraechAendern(await aktionsZugriff(), id, felder as Parameters<typeof gespraechAendern>[2]);
  });
}

export async function sammelAendernAktion(roh: unknown): Promise<Ergebnis<{ geaendert: number }>> {
  return sicher(async () => {
    const { ids, ...felder } = lesen(sammelEingabe, roh);
    return sammelAendern(await aktionsZugriff(), ids, felder);
  });
}

export async function gespraechLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => gespraechLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function nachrichtLoeschenAktion(roh: unknown): Promise<Ergebnis<{ gespraechGeloescht: boolean }>> {
  return sicher(async () => nachrichtLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function notizAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(notizEingabe, roh);
    await notizSchreiben(await aktionsZugriff(), p.id, p.text);
  });
}

export async function antwortenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(antwortEingabe, roh);
    await antworten(await aktionsZugriff(), p.id, p.text);
  });
}

export async function alsAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> {
  return sicher(async () => {
    const p = lesen(aufgabeEingabe, roh);
    const r = await alsAufgabe(await aktionsZugriff(), p.id, p.art, p.titel, p.zustaendigId ?? null);
    return { nummer: r.nummer };
  });
}

export async function eskalierenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => eskalieren(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function vorlageAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => vorlageAnlegen(await aktionsZugriff(), lesen(vorlageEingabe, roh)));
}

export async function vorlageAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(vorlageAendernEingabe, roh);
    await vorlageAendern(await aktionsZugriff(), id, felder);
  });
}

export async function vorlageLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => vorlageLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

// ---------- Adressen & Signaturen ----------

export async function adresseAnlegenAktion(roh: unknown): Promise<Ergebnis<{ ergebnis: AnlegenErgebnis }>> {
  return sicher(async () => ({ ergebnis: await adresseAnlegen(await aktionsZugriff(), lesen(adresseNeuEingabe, roh)) }));
}

export async function adresseLoeschenAktion(roh: unknown): Promise<Ergebnis<{ adresse: string; hinweise: string[] }>> {
  return sicher(async () => adresseLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function signaturNeuAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(signaturNeuEingabe, roh);
    await signaturNeu(await aktionsZugriff(), id, felder);
  });
}

export async function zugriffSetzenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(zugriffEingabe, roh);
    await zugriffSetzen(await aktionsZugriff(), p.id, p.personIds);
  });
}

export async function einrichtungErneutAktion(roh: unknown): Promise<Ergebnis<{ einrichtungsLink: string | null; mailGesendet: boolean }>> {
  return sicher(async () => einrichtungErneut(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function signaturHolenAktion(roh: unknown): Promise<Ergebnis<{ html: string; code: string }>> {
  return sicher(async () => {
    const p = lesen(signaturHolenEingabe, roh);
    return signaturHolen(await aktionsZugriff(), p.id, p.variante);
  });
}

export async function geraeteHilfeAktion(roh: unknown): Promise<Ergebnis<{ profil: string; dateiname: string; spark: string }>> {
  return sicher(async () => geraeteHilfe(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

/** „Meine Signatur“ (Mein Konto): jede Person ändert Name, Titel und Telefon ihrer eigenen Signatur */
export async function eigeneSignaturAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id, ...felder } = lesen(signaturNeuEingabe, roh);
    await eigeneSignaturAendern(await aktionsZugriff(), id, felder);
  });
}
