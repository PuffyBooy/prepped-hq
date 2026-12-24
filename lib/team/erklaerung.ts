import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { erklaerungPdf } from "@/lib/erklaerung-pdf";
import { erklaerungMail } from "@/lib/konto-mails";
import { protokolliere } from "@/lib/protokoll";
import type { Zugriff } from "@/lib/rechte";

/**
 * Zustimmung zur Mitarbeitererklärung speichern: Fassung und Zeitpunkt am Konto, dazu ein Eintrag im Protokoll
 * (Name, Datum, Fassung). Jede Person stimmt nur für sich selbst zu (kein Owner-Knopf „für andere“).
 */
export async function erklaerungZustimmen(z: Zugriff): Promise<void> {
  // Nur wenn noch offen: Ein zweiter Klick überschreibt weder den Zeitpunkt noch schreibt er ein zweites Protokoll
  const am = new Date();
  const geaendert = await db()
    .update(konto)
    .set({ erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: am, updatedAt: new Date() })
    .where(and(eq(konto.id, z.konto.id), or(isNull(konto.erklaerungFassung), lt(konto.erklaerungFassung, ERKLAERUNG_FASSUNG))))
    .returning({ id: konto.id });
  if (geaendert.length === 0) return;
  await protokolliere(z.akteur, "hat der Mitarbeitererklärung zugestimmt", `Fassung ${ERKLAERUNG_FASSUNG}`, "konto");
  await erklaerungBestaetigungSenden(z, am);
}

/**
 * Nach dem Zustimmen: Bestätigungs-Mail mit PDF an die Person selbst (ihr Beleg). Das ist die Antwort auf ihren eigenen Klick,
 * kein Versand an Dritte. Klappt die Mail nicht (kein Mail-Dienst, Fehler), bleibt die Zustimmung gültig.
 */
export async function erklaerungBestaetigungSenden(z: Zugriff, am: Date): Promise<void> {
  try {
    const pdf = await erklaerungPdf({ name: z.konto.name, am });
    await erklaerungMail(z.konto.email, z.konto.name, am, pdf);
  } catch (fehler) {
    console.error("Bestätigungs-Mail zur Mitarbeitererklärung nicht gesendet:", fehler instanceof Error ? fehler.name : "Fehler");
  }
}
