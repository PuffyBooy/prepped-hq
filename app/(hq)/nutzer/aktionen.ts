"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { kontoIdEingabe } from "@/lib/nutzer-schemas";
import { kontoAktion } from "@/lib/nutzer/aktionen";
import { kontoPanel, type KontoPanel } from "@/lib/nutzer/lesen";
import { einsichtBeenden, einsichtStarten } from "@/lib/nutzer/notfall";
import { aktionsZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";

/** Server-Actions von Prepped-Nutzer. Recht, Eingabe-Prüfung und Protokoll stecken in lib/nutzer/*; hier nur die angemeldete Person holen. */

export async function kontoPanelAktion(roh: unknown): Promise<Ergebnis<{ panel: KontoPanel }>> {
  return sicherInstallation(async () => {
    const p = kontoIdEingabe.safeParse(roh);
    if (!p.success) throw new Eingabefehler("Das Konto fehlt.");
    return { panel: await kontoPanel(await aktionsZugriff(), p.data.kontoId) };
  });
}

export async function kontoAktionAktion(roh: unknown): Promise<Ergebnis<{ hinweis: string }>> {
  return sicherInstallation(async () => kontoAktion(await aktionsZugriff(), roh));
}

export async function einsichtStartenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicherInstallation(async () => einsichtStarten(await aktionsZugriff(), roh));
}

export async function einsichtBeendenAktion(roh: unknown): Promise<Ergebnis> {
  return sicherInstallation(async () => einsichtBeenden(await aktionsZugriff(), roh));
}
