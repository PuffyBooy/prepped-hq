"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { aktionsZugriff } from "@/lib/sitzung";
import { umfrageAnlegen, umfrageStatusSetzen, zuWunschMachen } from "@/lib/umfragen/schreiben";

/** Server-Actions der Umfragen. Recht („Umfragen“), Eingabe-Prüfung (zod, Regeln aus dem Vertrag) und Protokoll stecken in lib/umfragen/*. */

export async function umfrageAnlegenAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> { return sicherInstallation(async () => umfrageAnlegen(await aktionsZugriff(), roh)); }
export async function umfrageStatusAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> { return sicherInstallation(async () => umfrageStatusSetzen(await aktionsZugriff(), roh)); }
export async function zuWunschAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicherInstallation(async () => zuWunschMachen(await aktionsZugriff(), roh)); }
