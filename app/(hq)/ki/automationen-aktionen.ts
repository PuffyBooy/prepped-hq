"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { zeitSeite, type AutomationZeile } from "@/lib/automationen/lesen";
import { zeitSetzen } from "@/lib/automationen/schreiben";
import { aktionsZugriff } from "@/lib/sitzung";

/** Server-Actions der Karte „Zeitgesteuert“ (Tab „Automatik“). Recht, Eingabe-Prüfung (zod) und Protokoll stecken in lib/automationen/. */

export async function zeitLesenAktion(): Promise<Ergebnis<{ automationen: AutomationZeile[] }>> {
  return sicher(async () => zeitSeite(await aktionsZugriff()));
}

export async function zeitSetzenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => zeitSetzen(await aktionsZugriff(), roh));
}
