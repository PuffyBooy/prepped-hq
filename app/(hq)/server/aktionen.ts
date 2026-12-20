"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { entwurfSpeichern } from "@/lib/serverstatus/entwurf";
import { serverDaten, type ServerDaten } from "@/lib/serverstatus/lesen";
import { aktionsZugriff } from "@/lib/sitzung";

export async function serverPruefenAktion(): Promise<Ergebnis<{ daten: ServerDaten }>> {
  return sicher(async () => ({ daten: await serverDaten(await aktionsZugriff(), true) }));
}

export async function entwurfAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => entwurfSpeichern(await aktionsZugriff(), roh));
}
