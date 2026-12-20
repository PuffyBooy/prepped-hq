import { and, eq, isNotNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { bestaetigung, bremse, konto, protokoll, teamSitzung } from "@/lib/db/schema";
import { kiAufraeumen } from "@/lib/ki/aufraeumen";
import { altesLoeschen } from "@/lib/postfach/eingang";
import { PROTOKOLL_TAGE, protokolliere, SYSTEM } from "@/lib/protokoll";

/**
 * Hintergrund-Jobs der Etappe 1 (laufen im hq-worker, scripts/worker.ts):
 * - Externe Konten sperren sich am Ablaufdatum selbst (docs/PLAN.md). Der Server lässt sie ohnehin schon ab der
 *   ersten Sekunde nicht mehr herein (lib/rechte.ts prüft `bis` bei jeder Anfrage); der Job setzt zusätzlich den
 *   Status „gesperrt“, beendet die Sitzungen und schreibt es ins Protokoll.
 * - Aufräumen: abgelaufene Sitzungen und Bestätigungen, alte Bremsen-Einträge, Protokoll nach 1 Jahr.
 */

/** Sperrt alle Konten mit vorbeigegangenem Ablaufdatum. Gibt die Zahl der gesperrten Konten zurück. */
export async function abgelaufeneKontenSperren(jetzt: Date = new Date()): Promise<number> {
  const faellig = await db()
    .select({ id: konto.id, name: konto.name, email: konto.email, bis: konto.bis })
    .from(konto)
    .where(and(eq(konto.status, "aktiv"), isNotNull(konto.bis), lt(konto.bis, jetzt)));
  for (const k of faellig) {
    // Bedingung nochmal im Update: ein Konto, das gerade verlängert wurde, bleibt unberührt
    const [gesperrt] = await db()
      .update(konto)
      .set({ status: "gesperrt", updatedAt: new Date() })
      .where(and(eq(konto.id, k.id), eq(konto.status, "aktiv"), lt(konto.bis, jetzt)))
      .returning({ id: konto.id });
    if (!gesperrt) continue;
    await db().delete(teamSitzung).where(eq(teamSitzung.userId, k.id));
    await protokolliere(SYSTEM, "Konto am Ablaufdatum automatisch gesperrt", `${k.name} (${k.email})`, "konto");
  }
  return faellig.length;
}

/** Alles Abgelaufene wegräumen; das Protokoll behält 1 Jahr */
export async function aufraeumen(jetzt: Date = new Date()): Promise<void> {
  await db().delete(teamSitzung).where(lt(teamSitzung.expiresAt, jetzt));
  await db().delete(bestaetigung).where(lt(bestaetigung.expiresAt, jetzt));
  await db().delete(bremse).where(lt(bremse.lastRequest, jetzt.getTime() - 24 * 60 * 60 * 1000));
  await db().delete(protokoll).where(lt(protokoll.zeit, new Date(jetzt.getTime() - PROTOKOLL_TAGE * 24 * 60 * 60 * 1000)));
  // Etappe 7: erledigte Postfach-Gespräche nach 24 Monaten (docs/MAIL.md)
  await altesLoeschen(jetzt);
  // Etappe 11: abgelaufene Codes und Tokens der KI-Verbindungen, verfallene Entwürfe, altes KI-Protokoll
  await kiAufraeumen(jetzt);
}
