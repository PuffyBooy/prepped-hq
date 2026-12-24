import "server-only";
import { and, eq, gt, gte, lt, ne, or } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { termin, terminErinnerung } from "@/lib/db/schema";
import { tagLang, tagVon, uhrVon, vorkommen } from "@/lib/kalender-regeln";
import { darf, zugriffFuerKonto } from "@/lib/rechte";
import { teilnehmerIds, terminSichtbar } from "./zugriff";

/**
 * Worker-Job „termine-erinnern“: Erinnerung vor einem Termin (aus dem Feld „Erinnerung“ im Termin) als Benachrichtigung an
 * die Ersteller:in und die Eingeladenen. Idempotent: Je Termin und Vorkommen steht höchstens ein Merkzettel in
 * `termin_erinnerung` (Primärschlüssel); wer ihn zuerst anlegt, darf benachrichtigen. Google-Termine haben ihre Erinnerung
 * in Google selbst und werden hier nicht erinnert. Gibt zurück, wie viele Benachrichtigungen verschickt wurden.
 */
export async function termineErinnern(jetzt: Date = new Date()): Promise<number> {
  const vorraus = new Date(jetzt.getTime() + 24 * 60 * 60_000);
  const kandidaten = await db().select().from(termin).where(and(
    gte(termin.erinnerungMin, 1), eq(termin.quelle, "hq"), lt(termin.start, vorraus), or(gt(termin.ende, jetzt), ne(termin.wiederholung, "keine")),
  ));
  const teil = await teilnehmerIds(kandidaten.map((t) => t.id));
  let gesendet = 0;
  for (const t of kandidaten) {
    // Vorkommen, deren Erinnerungszeit schon da ist, die aber noch nicht begonnen haben
    const bald = vorkommen(t, jetzt, vorraus).filter((v) => v.start > jetzt && v.start.getTime() - t.erinnerungMin * 60_000 <= jetzt.getTime());
    for (const v of bald) {
      const neu = await db().insert(terminErinnerung).values({ terminId: t.id, vorkommenStart: v.start }).onConflictDoNothing().returning({ t: terminErinnerung.terminId });
      if (neu.length === 0) continue;
      const empfaenger = [...new Set([...(t.erstellerId ? [t.erstellerId] : []), ...(teil.get(t.id) ?? [])])];
      for (const k of empfaenger) {
        const z = await zugriffFuerKonto(k, jetzt, { ohneErklaerung: true });
        if (!z || !darf(z, "kalender", "lesen") || !terminSichtbar(z, { erstellerId: t.erstellerId, teilnehmerIds: teil.get(t.id) ?? [], ebene: t.ebene })) continue;
        await benachrichtige(k, { art: "termin", text: t.ganztag ? `${tagLang(tagVon(v.start))}: ${t.titel}` : `Um ${uhrVon(v.start)} Uhr: ${t.titel}`, link: `/kalender?termin=${t.id}&tag=${tagVon(v.start)}` });
        gesendet++;
      }
    }
  }
  return gesendet;
}
