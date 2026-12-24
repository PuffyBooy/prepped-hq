import "server-only";
import { and, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { foerderung, frist, fristErinnerung, schuleKontakt } from "@/lib/db/schema";
import { erinnernErlaubt, erinnerungsText, faelligeErinnerung } from "@/lib/fristen-regeln";
import { wienerStunde } from "@/lib/heute-regeln";
import { darf, zugriffFuerKonto } from "@/lib/rechte";

/**
 * Worker-Job „fristen-erinnern“ (docs/PLAN.md: Erinnerung 7 und 1 Tag vorher). Läuft alle paar Minuten und ist idempotent:
 * Je Frist, Erinnerungs-Tage und Fristdatum steht höchstens ein Merkzettel in `frist_erinnerung` (eindeutiger Index). Wer den
 * Merkzettel zuerst anlegt, darf benachrichtigen; ein zweiter Lauf oder ein zweiter Worker findet ihn schon und tut nichts.
 * Ändert sich das Datum der Frist, gelten die Erinnerungen neu. Nicht vor 7:00 Wiener Zeit.
 * Gibt zurück, wie viele Benachrichtigungen verschickt wurden.
 */
export async function fristenErinnern(jetzt: Date = new Date()): Promise<number> {
  if (!erinnernErlaubt(wienerStunde(jetzt))) return 0;
  const heute = wienerTag(jetzt);
  // Erinnerungen reichen höchstens 60 Tage zurück (Obergrenze im Schema)
  const kandidaten = await db()
    .select({ id: frist.id, titel: frist.titel, datum: frist.datum, zustId: frist.zustId, erinnernTage: frist.erinnernTage, erledigt: frist.erledigt, antragId: foerderung.id, antragName: foerderung.programm, schuleId: schuleKontakt.id, schuleName: schuleKontakt.name })
    .from(frist)
    .leftJoin(foerderung, eq(foerderung.fristId, frist.id))
    .leftJoin(schuleKontakt, eq(schuleKontakt.fristId, frist.id))
    .where(and(eq(frist.erledigt, false), isNotNull(frist.zustId), gte(frist.datum, heute), lte(frist.datum, tageDazu(heute, 60))));

  let gesendet = 0;
  for (const f of kandidaten) {
    if (!f.zustId) continue;
    const schon = await db().select({ tage: fristErinnerung.tage }).from(fristErinnerung).where(and(eq(fristErinnerung.fristId, f.id), eq(fristErinnerung.fuerDatum, f.datum)));
    const { senden, markieren } = faelligeErinnerung(f, heute, schon.map((s) => s.tage));
    if (senden === null) continue;

    const empfaenger = await zugriffFuerKonto(f.zustId, jetzt, { ohneErklaerung: true });
    if (!empfaenger) continue; // Konto gesperrt oder abgelaufen: kein Merkzettel, später (z. B. nach Neuzuweisung) neu versuchen

    const neu = await db().insert(fristErinnerung).values(markieren.map((tage) => ({ fristId: f.id, tage, fuerDatum: f.datum }))).onConflictDoNothing().returning({ tage: fristErinnerung.tage });
    if (!neu.some((n) => n.tage === senden)) continue; // ein anderer Lauf war schneller

    try {
      await benachrichtige(f.zustId, {
        art: "frist",
        text: erinnerungsText({ titel: f.titel, datum: f.datum, zusatz: f.antragName }, heute),
        // Schritte aus dem Schul-CRM führen zur Seite „Schulen“ (Etappe 8)
        link: f.schuleId ? (darf(empfaenger, "schulen", "lesen") ? `/schulen?schule=${f.schuleId}` : null) : darf(empfaenger, "foerderungen", "lesen") ? (f.antragId ? `/foerderungen?antrag=${f.antragId}` : "/foerderungen") : null,
      });
      gesendet++;
    } catch (fehler) {
      // Nicht als gesendet merken, sonst ginge die Erinnerung verloren; der nächste Lauf versucht es erneut
      await db().delete(fristErinnerung).where(and(eq(fristErinnerung.fristId, f.id), eq(fristErinnerung.fuerDatum, f.datum), inArray(fristErinnerung.tage, neu.map((n) => n.tage))));
      throw fehler;
    }
  }
  return gesendet;
}
