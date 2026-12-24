import { eq } from "drizzle-orm";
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
  await db().update(konto).set({ erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: new Date(), updatedAt: new Date() }).where(eq(konto.id, z.konto.id));
  await protokolliere(z.akteur, "hat der Mitarbeitererklärung zugestimmt", `Fassung ${ERKLAERUNG_FASSUNG}`, "konto");
}
