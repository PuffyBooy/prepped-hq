import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { rolle, rolleRecht } from "@/lib/db/schema";
import { BEREICHE, STANDARD_ROLLEN, standardStufe } from "@/lib/rechte-regeln";

/**
 * Legt die festen Rollen und ihre Standard-Rechte an. Gehört zur Grundausstattung (ohne Rollen kann sich niemand
 * anmelden), darum läuft es nach jeder Migration (scripts/migrate.ts) und nicht nur im Seed.
 * Mehrfaches Ausführen ist unschädlich: vorhandene Rechte bleiben, wie der Owner sie geändert hat. Neue Bereiche
 * (spätere Etappen) bekommen ihren Standard nachgetragen.
 */
export async function rollenSicherstellen(db: PostgresJsDatabase<Record<string, unknown>>): Promise<void> {
  for (const r of STANDARD_ROLLEN) {
    await db
      .insert(rolle)
      .values({ schluessel: r.schluessel, name: r.name, eigen: false, gesperrt: r.gesperrt })
      .onConflictDoNothing({ target: rolle.schluessel });
    const [zeile] = await db.select({ id: rolle.id }).from(rolle).where(eq(rolle.schluessel, r.schluessel));
    if (!zeile) continue;
    for (const bereich of BEREICHE) {
      await db
        .insert(rolleRecht)
        .values({ rolleId: zeile.id, bereich, stufe: standardStufe(r.schluessel, bereich) })
        .onConflictDoNothing({ target: [rolleRecht.rolleId, rolleRecht.bereich] });
    }
  }
}
