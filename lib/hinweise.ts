import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { gueltigeHinweisId } from "@/lib/hinweise-regeln";

/** Was die Person schon gesehen hat. Je Konto eine Zeile in `einstellung` (Schlüssel `hinweise:<kontoId>`), keine eigene Tabelle. */

const schluessel = (kontoId: string) => `hinweise:${kontoId}`;

export async function gesehenListe(kontoId: string): Promise<Set<string>> {
  const z = (await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, schluessel(kontoId))))[0];
  return new Set(Array.isArray(z?.w) ? (z!.w as unknown[]).filter((x): x is string => typeof x === "string") : []);
}

export async function hinweisMerken(kontoId: string, id: string): Promise<void> {
  if (!gueltigeHinweisId(id)) throw new Error("Unbekannter Hinweis");
  const alt = await gesehenListe(kontoId);
  if (alt.has(id)) return;
  const neu = [...alt, id];
  await db()
    .insert(einstellung)
    .values({ schluessel: schluessel(kontoId), wertJson: neu })
    .onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: neu, geaendertAm: new Date() } });
}
