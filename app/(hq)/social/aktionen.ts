"use server";

import { revalidatePath } from "next/cache";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { KeinZugriffFehler } from "@/lib/rechte";
import { youtubeTrennen } from "@/lib/social/ausgang";
import { postDetail, socialSeite } from "@/lib/social/lesen";
import {
  aenderungAnfordern, anBufferUebergeben, aufgabeAnlegen, dateiLoeschen, freigeben, grafikAuftrag, ideeAnlegen, ideeInEntwurf, ideeStimme, ideeVerwerfen, kennzahlenEintragen,
  kommentieren, planungZurueckziehen, postAendern, postAnlegen, postLoeschen, postVerschieben, zurFreigabe, type FreigabeErgebnis,
} from "@/lib/social/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";
import type { PostDetail, SocialDaten } from "@/lib/social-typen";
import { Eingabefehler } from "@/lib/team/fehler";

/** Server-Actions von Social Media. Recht, Eingabe-Prüfung (zod) und Protokoll stecken in lib/social/*; hier wird nur die Person geholt. */

export async function datenAktion(roh: unknown): Promise<Ergebnis<{ daten: SocialDaten }>> {
  return sicher(async () => ({ daten: await socialSeite(await aktionsZugriff(), { als: typeof roh === "object" && roh && "als" in roh ? String((roh as { als: unknown }).als) : null }) }));
}
export async function detailAktion(roh: unknown): Promise<Ergebnis<{ detail: PostDetail }>> {
  return sicher(async () => {
    const id = typeof roh === "object" && roh && "id" in roh ? String((roh as { id: unknown }).id) : "";
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Eingabefehler("Diesen Post gibt es nicht.");
    return { detail: await postDetail(await aktionsZugriff(), id) };
  });
}
export async function postAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string; nummer: number }>> { return sicher(async () => postAnlegen(await aktionsZugriff(), roh)); }
export async function postAendernAktion(roh: unknown): Promise<Ergebnis<{ zurueckAnEntwurf: boolean }>> { return sicher(async () => postAendern(await aktionsZugriff(), roh)); }
export async function postVerschiebenAktion(roh: unknown): Promise<Ergebnis<{ zurueckAnEntwurf: boolean }>> { return sicher(async () => postVerschieben(await aktionsZugriff(), roh)); }
/** `freigegeben` ist nur wahr, wenn die Person selbst freigeben darf: Dann ist der Post schon freigegeben und übergeben (oder `hinweis` sagt, warum nicht). */
export async function zurFreigabeAktion(roh: unknown): Promise<Ergebnis<{ freigegeben: boolean; uebergeben: boolean; hinweis: string | null }>> {
  return sicher(async () => {
    const r = await zurFreigabe(await aktionsZugriff(), roh);
    return r ? { freigegeben: true, uebergeben: r.uebergeben, hinweis: r.hinweis } : { freigegeben: false, uebergeben: false, hinweis: null };
  });
}
export async function youtubeTrennenAktion(): Promise<Ergebnis> {
  return sicher(async () => {
    const z = await aktionsZugriff();
    if (!z.istOwner) throw new KeinZugriffFehler("YouTube trennen darf nur Alex (Owner).");
    await youtubeTrennen(z.akteur);
    revalidatePath("/social");
  });
}
export async function freigebenAktion(roh: unknown): Promise<Ergebnis<FreigabeErgebnis>> { return sicher(async () => freigeben(await aktionsZugriff(), roh)); }
export async function anBufferAktion(roh: unknown): Promise<Ergebnis<FreigabeErgebnis>> { return sicher(async () => anBufferUebergeben(await aktionsZugriff(), roh)); }
export async function aenderungAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => aenderungAnfordern(await aktionsZugriff(), roh)); }
export async function zurueckziehenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => planungZurueckziehen(await aktionsZugriff(), roh)); }
export async function postLoeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => postLoeschen(await aktionsZugriff(), roh)); }
export async function grafikAuftragAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => grafikAuftrag(await aktionsZugriff(), roh)); }
export async function kommentarAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => kommentieren(await aktionsZugriff(), roh)); }
export async function dateiLoeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => dateiLoeschen(await aktionsZugriff(), roh)); }
export async function ideeAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicher(async () => ideeAnlegen(await aktionsZugriff(), roh)); }
export async function ideeStimmeAktion(roh: unknown): Promise<Ergebnis<{ gestimmt: boolean }>> { return sicher(async () => ideeStimme(await aktionsZugriff(), roh)); }
export async function ideeUmwandelnAktion(roh: unknown): Promise<Ergebnis<{ postId: string }>> { return sicher(async () => ideeInEntwurf(await aktionsZugriff(), roh)); }
export async function ideeVerwerfenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => ideeVerwerfen(await aktionsZugriff(), roh)); }
export async function kennzahlenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => kennzahlenEintragen(await aktionsZugriff(), roh)); }
export async function aufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicher(async () => aufgabeAnlegen(await aktionsZugriff(), roh)); }
