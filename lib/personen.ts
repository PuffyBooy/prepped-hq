import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import type { PersonAuswahl } from "@/lib/postfach-typen";
import { darf, zugriffFuerKonto } from "@/lib/rechte";

/**
 * Aktive Konten (ohne Externe), die einen Bereich sehen bzw. ändern dürfen: für die Auswahl „Zuständig“ in Meldungen, Schulen und
 * Roadmap. Wer den Bereich nicht öffnen darf, kann auch nicht zuständig sein (sonst bekäme die Person Erinnerungen, die sie nicht öffnen kann).
 */
export async function personenMitRecht(bereich: string, aktion: "lesen" | "schreiben" = "lesen", jetzt: Date = new Date()): Promise<PersonAuswahl[]> {
  const zeilen = await db().select({ id: konto.id, name: konto.name, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv")).orderBy(asc(konto.name));
  const r: PersonAuswahl[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt, { ohneErklaerung: true });
    if (zg && zg.konto.rolleSchluessel !== "extern" && darf(zg, bereich, aktion)) r.push({ id: k.id, name: k.name });
  }
  return r;
}
