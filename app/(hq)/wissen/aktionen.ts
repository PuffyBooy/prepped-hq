"use server";

import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { versionLesen } from "@/lib/wissen/lesen";
import { favoritUmschalten, kommentieren, seiteAnlegen, seiteLoeschen, seiteSpeichern, sichtbarkeitSetzen, versionWiederherstellen } from "@/lib/wissen/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";
import type { Block } from "@/lib/wissen-regeln";
import { Eingabefehler } from "@/lib/team/fehler";

/** Server-Actions von Wissen. Recht, Sichtbarkeit, Eingabe-Prüfung (zod) und Protokoll stecken in lib/wissen/*. */

const versionEingabe = z.object({ id: z.string().uuid(), nr: z.number().int().min(1) });

export async function seiteAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string; pfad: string }>> { return sicher(async () => seiteAnlegen(await aktionsZugriff(), roh)); }
export async function speichernAktion(roh: unknown): Promise<Ergebnis<{ neueFassung: number | null }>> { return sicher(async () => seiteSpeichern(await aktionsZugriff(), roh)); }
export async function wiederherstellenAktion(roh: unknown): Promise<Ergebnis<{ neueFassung: number }>> { return sicher(async () => versionWiederherstellen(await aktionsZugriff(), roh)); }
export async function sichtbarkeitAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => sichtbarkeitSetzen(await aktionsZugriff(), roh)); }
export async function loeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => seiteLoeschen(await aktionsZugriff(), roh)); }
export async function kommentarAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => kommentieren(await aktionsZugriff(), roh)); }
export async function favoritAktion(roh: unknown): Promise<Ergebnis<{ favorit: boolean }>> { return sicher(async () => favoritUmschalten(await aktionsZugriff(), roh)); }
export async function versionAktion(roh: unknown): Promise<Ergebnis<{ titel: string; bloecke: Block[] }>> {
  return sicher(async () => {
    const p = versionEingabe.safeParse(roh);
    if (!p.success) throw new Eingabefehler("Diese Fassung gibt es nicht.");
    const v = await versionLesen(await aktionsZugriff(), p.data.id, p.data.nr);
    return { titel: v.titel, bloecke: v.bloecke };
  });
}
