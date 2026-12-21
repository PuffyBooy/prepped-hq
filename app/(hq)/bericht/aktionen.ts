"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  abschnittUmschalten, alsGeprueft, einstellungenSpeichern, entwurfJetzt, inGeneralPosten, kommentarSpeichern, perMail, zahlenNeuHolen,
} from "@/lib/bericht/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions vom Wochenbericht. Recht, Eingabe-Prüfung (zod), Bestätigung und Protokoll stecken in lib/bericht/*; hier wird nur die Person geholt. */

export async function entwurfAktion(): Promise<Ergebnis<{ id: string; neu: boolean }>> { return sicher(async () => entwurfJetzt(await aktionsZugriff())); }
export async function kommentarAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => kommentarSpeichern(await aktionsZugriff(), roh)); }
export async function abschnittAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => abschnittUmschalten(await aktionsZugriff(), roh)); }
export async function neuHolenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => zahlenNeuHolen(await aktionsZugriff(), roh)); }
export async function geprueftAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => alsGeprueft(await aktionsZugriff(), roh)); }
export async function mailAktion(roh: unknown): Promise<Ergebnis<{ anzahl: number; probleme: number }>> { return sicher(async () => { const r = await perMail(await aktionsZugriff(), roh); return { anzahl: r.gesendet, probleme: r.fehler }; }); }
export async function generalAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => inGeneralPosten(await aktionsZugriff(), roh)); }
export async function einstellungenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => einstellungenSpeichern(await aktionsZugriff(), roh)); }
