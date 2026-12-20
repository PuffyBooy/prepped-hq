import "server-only";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { foerderung, frist, konto } from "@/lib/db/schema";
import { istAntragArt, istAntragStatus, LEISTE_TAGE, type AntragArt, type AntragStatus, type FristArt } from "@/lib/fristen-regeln";
import type { AntragZeile, FristZeile, SeitenDaten } from "@/lib/fristen-typen";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { personenFuerFristen, sichtbarFuer } from "./zugriff";
import { istExtern } from "@/lib/chat/zugriff";

/**
 * Daten für die Seite „Förderungen & Fristen“: offene Fristen der nächsten 90 Tage (plus überfällige offene) und alle
 * Anträge. Nur, was die Person sehen darf (Externe: nur Zugewiesenes).
 */
export async function datenLesen(z: Zugriff, jetzt: Date = new Date()): Promise<SeitenDaten> {
  pruefe(z, "foerderungen", "lesen");
  const heute = wienerTag(jetzt);
  const bis = tageDazu(heute, LEISTE_TAGE);

  const fristZeilen = await db()
    .select({
      id: frist.id, titel: frist.titel, datum: frist.datum, art: frist.art, zustId: frist.zustId, zustName: konto.name,
      erinnernTage: frist.erinnernTage, erledigt: frist.erledigt, antragId: foerderung.id, antragName: foerderung.programm,
    })
    .from(frist)
    .leftJoin(konto, eq(konto.id, frist.zustId))
    .leftJoin(foerderung, eq(foerderung.fristId, frist.id))
    // Schritte aus dem Schul-CRM (Etappe 8) hängen an einer Frist, gehören aber auf die Seite „Schulen“, nicht hierher
    .where(and(eq(frist.erledigt, false), lte(frist.datum, bis), sichtbarFuer(z, frist.zustId), sql`not exists (select 1 from schule_kontakt s where s.frist_id = ${frist.id})`))
    .orderBy(asc(frist.datum), asc(frist.titel));
  const fristen: FristZeile[] = fristZeilen.map((f) => ({ ...f, art: f.art as FristArt, zustName: f.zustName ?? null, antragId: f.antragId ?? null, antragName: f.antragName ?? null }));

  const antragZeilen = await db()
    .select({
      id: foerderung.id, stelle: foerderung.stelle, programm: foerderung.programm, art: foerderung.art, betrag: foerderung.betrag,
      status: foerderung.status, zustaendigId: foerderung.zustaendigId, zustaendigName: konto.name, fristId: foerderung.fristId,
      fristTitel: frist.titel, fristDatum: frist.datum, fristErledigt: frist.erledigt, erinnernTage: frist.erinnernTage,
      unterlagen: foerderung.unterlagenJson, notizen: foerderung.notizen, ergebnis: foerderung.ergebnis,
    })
    .from(foerderung)
    .leftJoin(konto, eq(konto.id, foerderung.zustaendigId))
    .leftJoin(frist, eq(frist.id, foerderung.fristId))
    .where(sichtbarFuer(z, foerderung.zustaendigId))
    .orderBy(sql`${frist.datum} asc nulls last`, asc(foerderung.programm));
  const antraege: AntragZeile[] = antragZeilen.map((a) => ({
    ...a,
    art: (istAntragArt(a.art) ? a.art : "foerderung") as AntragArt,
    status: (istAntragStatus(a.status) ? a.status : "idee") as AntragStatus,
    zustaendigName: a.zustaendigName ?? null,
    fristTitel: a.fristTitel ?? null,
    fristDatum: a.fristDatum ?? null,
    fristErledigt: a.fristErledigt ?? false,
    erinnernTage: a.erinnernTage ?? [],
  }));

  return {
    heute, fristen, antraege,
    // Externe sehen keine Teamliste
    personen: istExtern(z) ? [] : await personenFuerFristen(jetzt),
    ich: z.konto.id,
    darfSchreiben: darf(z, "foerderungen", "schreiben") && !istExtern(z),
  };
}
