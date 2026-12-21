"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { schuleDetail, type SchuleDetail } from "@/lib/schulen/lesen";
import {
  ablehnenRueckgaengig, anfrageAblehnen, anfrageUebernehmen, anfrageZuweisen, aufgabeAusSchule, schrittErledigen, schrittSetzen, schuleAnlegen, statusSetzen,
  verlaufHinzufuegen, zugangVerlaengern, zustaendigSetzen,
} from "@/lib/schulen/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";

/** Server-Actions der Schulen. Recht („Schulen“), Eingabe-Prüfung (zod) und Protokoll stecken in lib/schulen/*. */

export async function detailAktion(roh: unknown): Promise<Ergebnis<{ detail: SchuleDetail }>> {
  return sicherInstallation(async () => {
    const id = typeof roh === "object" && roh && "schuleId" in roh ? String((roh as { schuleId: unknown }).schuleId) : "";
    const d = await schuleDetail(await aktionsZugriff(), id);
    if (!d) throw new Eingabefehler("Diese Schule gibt es nicht mehr.");
    return { detail: d };
  });
}
export async function schuleAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicherInstallation(async () => schuleAnlegen(await aktionsZugriff(), roh)); }
export async function anfrageUebernehmenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> { return sicherInstallation(async () => anfrageUebernehmen(await aktionsZugriff(), roh)); }
export async function anfrageZuweisenAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => anfrageZuweisen(await aktionsZugriff(), roh)); }
export async function anfrageAblehnenAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => anfrageAblehnen(await aktionsZugriff(), roh)); }
export async function ablehnenRueckgaengigAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => ablehnenRueckgaengig(await aktionsZugriff(), roh)); }
export async function statusAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => statusSetzen(await aktionsZugriff(), roh)); }
export async function zustaendigAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => zustaendigSetzen(await aktionsZugriff(), roh)); }
export async function verlaufAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => verlaufHinzufuegen(await aktionsZugriff(), roh)); }
export async function schrittAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => schrittSetzen(await aktionsZugriff(), roh)); }
export async function schrittErledigtAktion(roh: unknown): Promise<Ergebnis> { return sicherInstallation(async () => schrittErledigen(await aktionsZugriff(), roh)); }
export async function aufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number }>> { return sicherInstallation(async () => aufgabeAusSchule(await aktionsZugriff(), roh)); }
export async function zugangVerlaengernAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> { return sicherInstallation(async () => zugangVerlaengern(await aktionsZugriff(), roh)); }
