import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { kanal, kanalMitglied, konto, rolle } from "@/lib/db/schema";
import { START_KANAELE, STANDARD_KANAELE } from "@/lib/chat-regeln";

/**
 * Legt die Standard-Kanäle aus entwurf/BRIEF.md an (#general …). Läuft nach jeder Migration (scripts/migrate.ts), wie die
 * Rollen: Mehrfaches Ausführen ist unschädlich. Wer einen Standard-Kanal umbenannt, archiviert oder verlassen hat, bleibt
 * unberührt (der Schlüssel `standard` wird gesucht, nicht der Name). Nur wenn ein Kanal NEU entsteht, kommen die
 * vorhandenen Konten (außer Externen) in die Start-Kanäle (#general, #announcements).
 */
export async function standardKanaeleSicherstellen(db: PostgresJsDatabase<Record<string, unknown>>): Promise<void> {
  for (const k of STANDARD_KANAELE) {
    const [da] = await db.select({ id: kanal.id }).from(kanal).where(eq(kanal.standard, k.schluessel));
    if (da) continue;
    // Ein von Hand angelegter Kanal mit demselben Namen? Dann wird er zum Standard-Kanal (kein zweiter mit gleichem Namen).
    const [gleichnamig] = await db.select({ id: kanal.id, standard: kanal.standard }).from(kanal).where(and(eq(kanal.art, "kanal"), eq(kanal.name, k.schluessel)));
    if (gleichnamig) {
      if (!gleichnamig.standard) await db.update(kanal).set({ standard: k.schluessel }).where(eq(kanal.id, gleichnamig.id));
      continue;
    }
    const [neu] = await db.insert(kanal).values({ name: k.schluessel, art: "kanal", beschreibung: k.beschreibung, privat: false, standard: k.schluessel }).returning({ id: kanal.id });
    if (!neu || !(START_KANAELE as readonly string[]).includes(k.schluessel)) continue;
    const konten = await db
      .select({ id: konto.id })
      .from(konto)
      .leftJoin(rolle, eq(konto.rolleId, rolle.id))
      // Konten ohne Rolle gibt es nicht im Betrieb; ne() lässt sie bei NULL ohnehin aus, darum die Rolle ausdrücklich prüfen
      .where(and(eq(konto.status, "aktiv"), isNotNull(rolle.id), ne(rolle.schluessel, "extern")));
    if (konten.length > 0) await db.insert(kanalMitglied).values(konten.map((c) => ({ kanalId: neu.id, kontoId: c.id }))).onConflictDoNothing();
  }
}

/**
 * Mitgliedschaften passend zur Rolle setzen: nach dem Anlegen eines Kontos und nach jedem Rollenwechsel.
 * - Nicht extern: kommt in die Start-Kanäle (#general, #announcements); weitere Kanäle tritt die Person selbst bei.
 * - Extern: Externe sind nur in Kanälen, in die sie ausdrücklich eingeladen wurden. Bei einem Wechsel zu „Extern“
 *   gehen darum alle bisherigen Mitgliedschaften weg (auch Direktnachrichten: Externe haben keine).
 */
export async function mitgliedschaftenFuerRolle(db: PostgresJsDatabase<Record<string, unknown>>, kontoId: string, rolleSchluessel: string | null): Promise<void> {
  if (rolleSchluessel === "extern") {
    await db.delete(kanalMitglied).where(eq(kanalMitglied.kontoId, kontoId));
    return;
  }
  const ziele = await db.select({ id: kanal.id }).from(kanal).where(and(inArray(kanal.standard, [...START_KANAELE]), eq(kanal.archiviert, false)));
  if (ziele.length > 0) await db.insert(kanalMitglied).values(ziele.map((z) => ({ kanalId: z.id, kontoId }))).onConflictDoNothing();
}
