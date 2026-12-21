import "server-only";
import { desc, eq } from "drizzle-orm";
import { berichtHeuteSatz } from "@/lib/bericht-regeln";
import { db } from "@/lib/db";
import { wochenbericht } from "@/lib/db/schema";
import { istExtern } from "@/lib/chat/zugriff";
import { darf, type Zugriff } from "@/lib/rechte";
import { statusVon } from "./lesen";

export type HeuteBericht = { id: string; satz: string };

/**
 * Karte „Wochenbericht“ auf Heute. Nur für den Owner (nur er prüft und sendet) mit Recht „Wochenbericht“, nie für Externe.
 * Sie erscheint nur, wenn der neueste echte Bericht (keine Beispiel-Berichte) noch als Entwurf wartet oder geprüft und
 * sendebereit ist; sonst bleibt sie leise (null). Enthält nur Kalenderwoche und Status, nie Inhalte oder Zahlen des Berichts.
 */
export async function berichtHeute(z: Zugriff): Promise<HeuteBericht | null> {
  if (!z.istOwner || istExtern(z) || !darf(z, "bericht", "lesen")) return null;
  const [r] = await db().select({ id: wochenbericht.id, kw: wochenbericht.kw, status: wochenbericht.status }).from(wochenbericht).where(eq(wochenbericht.beispiel, false)).orderBy(desc(wochenbericht.jahr), desc(wochenbericht.kw)).limit(1);
  if (!r) return null;
  const satz = berichtHeuteSatz(statusVon(r.status), r.kw);
  return satz ? { id: r.id, satz } : null;
}
