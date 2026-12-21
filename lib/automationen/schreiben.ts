import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { AUTOMATION_INFO, darfAutomation, zeitEingabeSchema, zeitEinstellungAusWert, zeitEinstellungSchluessel } from "./regeln";

/** Eigene Einstellung lesen */
export async function zeitEinstellungLesen(kontoId: string) {
  const [e] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, zeitEinstellungSchluessel(kontoId)));
  return zeitEinstellungAusWert(e?.w);
}

/**
 * Eine Automation für sich selbst ein- oder ausschalten. Jede Person ändert nur ihre EIGENE Einstellung (die Konto-ID kommt aus der
 * Sitzung, nie aus der Eingabe). Sentry und Budget nur für Owner und Admin. Die Änderung steht im Protokoll.
 */
export async function zeitSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = zeitEingabeSchema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const { automation, an } = p.data;
  if (!darfAutomation(z.konto.rolleSchluessel, automation)) throw new KeinZugriffFehler("Das darf nur, wer Owner oder Admin ist.");
  const jetzt = await zeitEinstellungLesen(z.konto.id);
  const neu = { ...jetzt, [automation]: an };
  await db()
    .insert(einstellung)
    .values({ schluessel: zeitEinstellungSchluessel(z.konto.id), wertJson: neu })
    .onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: neu, geaendertAm: new Date() } });
  await protokolliere(z.akteur, `${AUTOMATION_INFO[automation].name} ${an ? "eingeschaltet" : "ausgeschaltet"}`, z.konto.name, "ki");
}
