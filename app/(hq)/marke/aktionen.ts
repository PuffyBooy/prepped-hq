"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { dateiFreigeben, dateiLoeschen, videoBeschreiben, hashtagsSetzen, vorlageAendern, vorlageAnlegen, vorlageLoeschen } from "@/lib/marke/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions des Marken-Ordners. Recht, Eingabe-Prüfung (zod) und Protokoll stecken in lib/marke/*. Das Hochladen läuft über api/medien. */

export async function freigebenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => dateiFreigeben(await aktionsZugriff(), roh)); }
export async function loeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => dateiLoeschen(await aktionsZugriff(), roh)); }
export async function vorlageAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicher(async () => vorlageAnlegen(await aktionsZugriff(), roh)); }
export async function vorlageAendernAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => vorlageAendern(await aktionsZugriff(), roh)); }
export async function vorlageLoeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => vorlageLoeschen(await aktionsZugriff(), roh)); }
export async function hashtagsAktion(roh: unknown): Promise<Ergebnis<{ hashtags: string }>> { return sicher(async () => hashtagsSetzen(await aktionsZugriff(), roh)); }
export async function videoBeschreibenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => { await videoBeschreiben(await aktionsZugriff(), roh); }); }
