"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { entscheiden, inhaltAnsehen, naechsteUebernehmen, notfallMelden, uebernehmen, zustaendigSetzen } from "@/lib/meldungen/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions von Meldungen. Recht, Eingabe-Prüfung und Protokoll stecken in lib/meldungen/*; hier nur die angemeldete Person holen. */

export async function uebernehmenAktion(roh: unknown): Promise<Ergebnis<{ nummer: string }>> {
  return sicherInstallation(async () => uebernehmen(await aktionsZugriff(), roh));
}
export async function naechsteAktion(): Promise<Ergebnis<{ meldungId: string | null; nummer: string | null }>> {
  return sicherInstallation(async () => {
    const r = await naechsteUebernehmen(await aktionsZugriff());
    return { meldungId: r?.meldungId ?? null, nummer: r?.nummer ?? null };
  });
}
export async function zustaendigAktion(roh: unknown): Promise<Ergebnis> {
  return sicherInstallation(async () => zustaendigSetzen(await aktionsZugriff(), roh));
}
export async function inhaltAnsehenAktion(roh: unknown): Promise<Ergebnis<{ adminPfad: string }>> {
  return sicherInstallation(async () => inhaltAnsehen(await aktionsZugriff(), roh));
}
export async function entscheidenAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> {
  return sicherInstallation(async () => entscheiden(await aktionsZugriff(), roh));
}
export async function notfallAktion(roh: unknown): Promise<Ergebnis<{ empfaenger: number }>> {
  return sicherInstallation(async () => notfallMelden(await aktionsZugriff(), roh));
}
