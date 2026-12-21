import "server-only";
import { and, eq, like, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { wunsch } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { preppedEingerichtet, wuenscheLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { WUNSCH_ROLLEN } from "@/lib/prepped-vertrag";
import { BEISPIEL_PRAEFIX } from "./lesen";

/**
 * Worker-Job „bereiche-abgleich“, Teil Wünsche: übernimmt die anonymen Wünsche aus dem Feedback in Prepped (Text, Rolle, Stimmen, nie ein
 * Konto) und hält die Stimmen aktuell. Status, Thema, Aufgabe und Begründung gehören dem HQ und werden nie überschrieben. Sobald Prepped
 * verbunden ist und antwortet, verschwinden die Beispiel-Wünsche aus dem Seed.
 */
const SYSTEM: Handelnder = { id: "hq-worker", rolle: "System" };

export async function wuenscheAbgleichen(): Promise<{ neu: number; aktualisiert: number }> {
  if (!preppedEingerichtet()) return { neu: 0, aktualisiert: 0 };
  const a = await wuenscheLesen(SYSTEM);
  if (a.zustand !== "ok") return { neu: 0, aktualisiert: 0 };
  const installation = aktiveInstallation();
  await db().delete(wunsch).where(and(eq(wunsch.installation, installation), like(wunsch.externId, `${BEISPIEL_PRAEFIX}%`)));
  let neu = 0;
  let aktualisiert = 0;
  for (const w of a.daten.wuensche) {
    const rolle = (WUNSCH_ROLLEN as readonly string[]).includes(w.rolle) ? w.rolle : "unbekannt";
    const eingefuegt = await db().insert(wunsch).values({ installation, text: w.text, rolle, quelle: "feedback", stimmen: w.stimmen, externId: w.id, erstelltAm: new Date(w.zeit) })
      .onConflictDoUpdate({ target: [wunsch.installation, wunsch.externId], targetWhere: sql`${wunsch.externId} is not null`, set: { stimmen: w.stimmen } }).returning({ id: wunsch.id, neu: sql<boolean>`xmax = 0` });
    if (eingefuegt[0]?.neu) neu++; else aktualisiert++;
  }
  return { neu, aktualisiert };
}
