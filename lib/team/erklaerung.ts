import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { protokolliere } from "@/lib/protokoll";
import type { Zugriff } from "@/lib/rechte";

/**
 * Zustimmung zur Mitarbeitererklärung speichern: Fassung und Zeitpunkt am Konto, dazu ein Eintrag im Protokoll
 * (Name, Datum, Fassung). Jede Person stimmt nur für sich selbst zu (kein Owner-Knopf „für andere“).
 */
export async function erklaerungZustimmen(z: Zugriff): Promise<void> {
  // Nur wenn noch offen: Ein zweiter Klick überschreibt weder den Zeitpunkt noch schreibt er ein zweites Protokoll
  const geaendert = await db()
    .update(konto)
    .set({ erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: new Date(), updatedAt: new Date() })
    .where(and(eq(konto.id, z.konto.id), or(isNull(konto.erklaerungFassung), lt(konto.erklaerungFassung, ERKLAERUNG_FASSUNG))))
    .returning({ id: konto.id });
  if (geaendert.length === 0) return;
  await protokolliere(z.akteur, "hat der Mitarbeitererklärung zugestimmt", `Fassung ${ERKLAERUNG_FASSUNG}`, "konto");
}
