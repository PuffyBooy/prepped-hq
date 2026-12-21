"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import {
  aufgabeAusWunsch, themaAnlegen, themaAufgabeVerknuepfen, themaLoeschen, themaStatusSetzen, wunschBenachrichtigen, wunschErfassen, wunschStatusSetzen, wunschZuThema,
} from "@/lib/roadmap/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions von Roadmap & Wünsche. Recht („Roadmap“), Eingabe-Prüfung (zod) und Protokoll stecken in lib/roadmap/*. */

export async function wunschErfassenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicherInstallation(async () => wunschErfassen(await aktionsZugriff(), roh)); }
export async function wunschStatusAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => wunschStatusSetzen(await aktionsZugriff(), roh)); }
export async function wunschThemaAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => wunschZuThema(await aktionsZugriff(), roh)); }
export async function wunschAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicherInstallation(async () => aufgabeAusWunsch(await aktionsZugriff(), roh)); }
export async function wunschBenachrichtigenAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> { return sicherInstallation(async () => wunschBenachrichtigen(await aktionsZugriff(), roh)); }
export async function themaAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicherInstallation(async () => themaAnlegen(await aktionsZugriff(), roh)); }
export async function themaStatusAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => themaStatusSetzen(await aktionsZugriff(), roh)); }
export async function themaAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicherInstallation(async () => themaAufgabeVerknuepfen(await aktionsZugriff(), roh)); }
export async function themaLoeschenAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => themaLoeschen(await aktionsZugriff(), roh)); }
