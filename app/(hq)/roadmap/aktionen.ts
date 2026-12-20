"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  aufgabeAusWunsch, themaAnlegen, themaAufgabeVerknuepfen, themaLoeschen, themaStatusSetzen, wunschBenachrichtigen, wunschErfassen, wunschStatusSetzen, wunschZuThema,
} from "@/lib/roadmap/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions von Roadmap & Wünsche. Recht („Roadmap“), Eingabe-Prüfung (zod) und Protokoll stecken in lib/roadmap/*. */

export async function wunschErfassenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicher(async () => wunschErfassen(await aktionsZugriff(), roh)); }
export async function wunschStatusAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => wunschStatusSetzen(await aktionsZugriff(), roh)); }
export async function wunschThemaAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => wunschZuThema(await aktionsZugriff(), roh)); }
export async function wunschAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicher(async () => aufgabeAusWunsch(await aktionsZugriff(), roh)); }
export async function wunschBenachrichtigenAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> { return sicher(async () => wunschBenachrichtigen(await aktionsZugriff(), roh)); }
export async function themaAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicher(async () => themaAnlegen(await aktionsZugriff(), roh)); }
export async function themaStatusAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => themaStatusSetzen(await aktionsZugriff(), roh)); }
export async function themaAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicher(async () => themaAufgabeVerknuepfen(await aktionsZugriff(), roh)); }
export async function themaLoeschenAktion(roh: unknown): Promise<Ergebnis> { return sicher(async () => themaLoeschen(await aktionsZugriff(), roh)); }
