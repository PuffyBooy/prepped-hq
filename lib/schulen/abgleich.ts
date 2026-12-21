import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { schuleKontakt } from "@/lib/db/schema";
import { aktiveInstallation, aktivePraefix, externIdMitPraefix, installationFinden } from "@/lib/integrationen/installationen";
import { preppedEingerichtet, schulAnfragenLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { preppedAufnehmen, type PreppedEintrag } from "@/lib/postfach/eingang";
import { kontenMitRecht } from "@/lib/prepped-abgleich";
import { schulAnfragenSchema } from "@/lib/prepped-vertrag";
import { mitSpeicher } from "@/lib/zahlen/speicher";
import { ANFRAGEN_SCHLUESSEL } from "./lesen";

/**
 * Worker-Job „bereiche-abgleich“, Teil Schulen: Jede neue Schulanfrage aus Prepped (`schul_anfrage`, nur gelesen) erscheint zusätzlich als
 * Gespräch im Postfach (Quelle `prepped_schule`, Kategorie Schulzugang; der Verweis `extern_id` verhindert Doppeltes) und löst eine
 * Benachrichtigung an alle mit Recht „Schulen“ (voll) aus. Mit Ansprechperson und Mail der Schule (Geschäftskontakt), nie mit Daten von Schüler:innen.
 */
const SYSTEM: Handelnder = { id: "hq-worker", rolle: "System" };

export async function schulAnfragenAbgleichen(jetzt: Date = new Date()): Promise<{ anfragen: number; neu: number }> {
  if (!preppedEingerichtet()) return { anfragen: 0, neu: 0 };
  const q = await mitSpeicher(ANFRAGEN_SCHLUESSEL, schulAnfragenSchema, () => schulAnfragenLesen(SYSTEM), { erzwingen: true, jetzt });
  if (q.zustand !== "ok") return { anfragen: 0, neu: 0 };
  const eintraege: PreppedEintrag[] = q.daten.anfragen.map((a) => ({
    quelle: "prepped_schule", externId: externIdMitPraefix(a.id), betreff: `Schulanfrage: ${a.schule}`.slice(0, 200), zeit: new Date(a.eingang),
    text: [`${a.schule}, ${a.ort} (${a.schulform}${a.bundesland ? `, ${a.bundesland}` : ""})`, `Ansprechperson: ${a.ansprechperson}${a.funktion ? `, ${a.funktion}` : ""}`, a.klassen ? `Klassen: ${a.klassen}` : "", "", a.nachricht].filter((x, i) => x || i === 3).join("\n"),
    vonName: a.ansprechperson, vonAdresse: a.kontaktMail,
  }));
  const ids = new Map<string, string>(); // Schlüssel: externe ID MIT Installations-Präfix
  const neu = await preppedAufnehmen(eintraege, ids);
  if (neu > 0) {
    const installation = aktiveInstallation();
    const empf = await kontenMitRecht("schulen", "schreiben", jetzt);
    for (const a of q.daten.anfragen) {
      if (!ids.has(externIdMitPraefix(a.id))) continue;
      for (const k of empf) await benachrichtige(k, { art: "schule", text: `${installation !== "prepped" ? `${installationFinden(installation)?.name ?? installation}: ` : ""}Neue Schulanfrage: ${a.schule}, ${a.ort}.`, link: "/schulen" });
    }
  }
  // schon übernommene Schulen mit dem Gespräch verbinden
  for (const [extern, gespraech] of ids) await db().update(schuleKontakt).set({ postfachGespraechId: gespraech }).where(and(eq(schuleKontakt.installation, aktiveInstallation()), eq(schuleKontakt.schulAnfrageId, extern.slice(aktivePraefix().length)), isNull(schuleKontakt.postfachGespraechId)));
  return { anfragen: q.daten.anfragen.length, neu };
}
