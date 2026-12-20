import "server-only";
import { asc, eq } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";

/**
 * Wer darf in Social Media und im Marken-Ordner was? Zentrale Stelle (wie lib/fristen/zugriff.ts).
 * - Lesen setzt das Recht „Social Media“ (lesen) voraus, Ändern „voll“. Standard: Owner, Admin, Social Media und Extern haben „voll“.
 * - FREIGEBEN darf nur der Owner (Alex), auch wenn jemand „voll“ hat. Das gilt am Server, nicht nur im Knopf.
 * - Externe (Sarah) sehen nur Posts, bei denen sie den Grafik-Auftrag haben, und dürfen dort hochladen und kommentieren.
 *   Sie legen nichts an, ändern nichts, geben nichts frei, sehen keine Kennzahlen und keine Ideen.
 */

export const NUR_OWNER_FREIGABE = "Freigeben darf nur Alex (Owner).";
export const NUR_INTERN = "Das dürfen nur Teammitglieder mit Recht „Social Media“ (voll), keine externen Konten.";
export const KEIN_POST = "Diesen Post gibt es nicht, oder du hast keinen Zugriff darauf.";

/** Anlegen, ändern, zur Freigabe schicken: Recht „voll“ und nicht extern */
export function schreibenPruefen(z: Zugriff, bereich: "social" | "marke" = "social"): void {
  pruefe(z, bereich, "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
}

/** Nur der Owner gibt frei (Posts und Dateien im Marken-Ordner) */
export function freigebenPruefen(z: Zugriff): void {
  if (!z.istOwner || istExtern(z)) throw new KeinZugriffFehler(NUR_OWNER_FREIGABE);
}

/** Aktive externe Konten mit Recht „Social Media“ (lesen) für „Grafik an …“ */
export async function externePersonen(jetzt: Date = new Date()): Promise<{ id: string; name: string }[]> {
  const zeilen = await db().select({ id: konto.id, name: konto.name, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv")).orderBy(asc(konto.name));
  const r: { id: string; name: string }[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (zg && istExtern(zg) && darf(zg, "social", "lesen")) r.push({ id: k.id, name: k.name });
  }
  return r;
}
