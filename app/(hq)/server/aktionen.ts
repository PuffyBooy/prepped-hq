"use server";

import { sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { entwurfSpeichern } from "@/lib/serverstatus/entwurf";
import { serverDaten, type ServerDaten } from "@/lib/serverstatus/lesen";
import { aktionsZugriff } from "@/lib/sitzung";

export async function serverPruefenAktion(): Promise<Ergebnis<{ daten: ServerDaten }>> {
  return sicherInstallation(async () => ({ daten: await serverDaten(await aktionsZugriff(), true) }));
}

export async function entwurfAktion(roh: unknown): Promise<Ergebnis> {
  return sicherInstallation(async () => entwurfSpeichern(await aktionsZugriff(), roh));
}
