"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { aktionRueckgaengig } from "@/lib/ki/rueckgaengig";
import { autoSetzen, pauseSetzen, vorgabeSetzen, entwurfAblehnen, entwurfBestaetigen, eigenesRechtSetzen, erlaubteKisSetzen, kiRechtSetzen, verbindungTrennen, werSetzen, zugangSetzen } from "@/lib/ki/schreiben";
import { schluesselErzeugen } from "@/lib/ki/schluessel";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions von „KI verbinden“. Recht, Eingabe-Prüfung (zod) und Protokoll stecken in lib/ki/schreiben.ts; hier wird nur die Person geholt. */

export async function trennenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => verbindungTrennen(await aktionsZugriff(), roh)); }
export async function eigenesRechtAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => eigenesRechtSetzen(await aktionsZugriff(), roh)); }
export async function bestaetigenAktion(roh: unknown): Promise<Ergebnis<{ ergebnis: string }>> { return sicher(async () => entwurfBestaetigen(await aktionsZugriff(), roh)); }
export async function ablehnenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => entwurfAblehnen(await aktionsZugriff(), roh)); }
export async function werAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => werSetzen(await aktionsZugriff(), roh)); }
export async function erlaubteKisAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => erlaubteKisSetzen(await aktionsZugriff(), roh)); }
export async function kiRechtAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => kiRechtSetzen(await aktionsZugriff(), roh)); }
export async function zugangAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => zugangSetzen(await aktionsZugriff(), roh)); }
export async function autoAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => autoSetzen(await aktionsZugriff(), roh)); }
export async function pauseAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => pauseSetzen(await aktionsZugriff(), roh)); }
export async function rueckgaengigAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => aktionRueckgaengig(await aktionsZugriff(), roh)); }
export async function vorgabeAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => vorgabeSetzen(await aktionsZugriff(), roh)); }
export async function schluesselAktion(roh: unknown): Promise<Ergebnis<{ schluessel: string; bis: string }>> { return sicher(async () => schluesselErzeugen(await aktionsZugriff(), roh)); }
