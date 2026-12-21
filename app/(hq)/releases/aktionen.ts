"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { imSocialPosten, inReleasesPosten, jetztPruefen, releaseAendern } from "@/lib/releases/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions von Releases. Recht, Eingabe-Prüfung (zod), Bestätigung und Protokoll stecken in lib/releases/*; hier wird nur die Person geholt. */

export async function pruefenAktion(): Promise<Ergebnis<{ neu: number }>> { return sicher(async () => ({ neu: (await jetztPruefen(await aktionsZugriff())).neu })); }
export async function aendernAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => releaseAendern(await aktionsZugriff(), roh)); }
export async function inReleasesPostenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => { await inReleasesPosten(await aktionsZugriff(), roh); }); }
export async function imSocialPostenAktion(roh: unknown): Promise<Ergebnis<{ postId: string; nummer: number }>> { return sicher(async () => imSocialPosten(await aktionsZugriff(), roh)); }
