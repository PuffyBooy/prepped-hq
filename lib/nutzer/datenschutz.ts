import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { dsgvoFrist } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import type { Datenschutz } from "@/lib/prepped-vertrag";
import { dsFristAm, dsFristStufe, type DsFristStufe } from "@/lib/zahlen-regeln";

/**
 * Datenschutz-Anfragen (DSGVO): 30 Tage ab Eingang. Prepped liefert die Anfragen (nur Art, Eingang, Status, Verweise, keine Namen,
 * keine Mail-Adressen); das HQ legt je Anfrage genau eine Zeile `dsgvo_frist` an (Eingang + 30 Tage) und erinnert vor Ablauf.
 */

export type DsgvoZeile = {
  id: string; art: string; eingang: string; status: string; kontoNummer: string | null; identitaetGeprueft: boolean; unter14: boolean;
  fristAm: string; stufe: DsFristStufe; tage: number;
};

export async function dsgvoAbgleichen(d: Datenschutz, jetzt: Date = new Date()): Promise<DsgvoZeile[]> {
  const heute = wienerTag(jetzt);
  const installation = aktiveInstallation();
  if (d.anfragen.length > 0) {
    // Die Frist bleibt, wie sie beim ersten Eingang berechnet wurde (kein Überschreiben im Konfliktfall)
    await db()
      .insert(dsgvoFrist)
      .values(d.anfragen.map((a) => ({ installation, anfrageRef: a.id, art: a.art, eingangAm: new Date(a.eingang), fristAm: dsFristAm(a.eingang) })))
      .onConflictDoNothing({ target: [dsgvoFrist.installation, dsgvoFrist.anfrageRef] });
    // „erledigt“ kommt nur aus Prepped
    const erledigt = d.anfragen.filter((a) => a.status === "erledigt").map((a) => a.id);
    if (erledigt.length > 0) await db().update(dsgvoFrist).set({ erledigtAm: sql`coalesce(${dsgvoFrist.erledigtAm}, ${jetzt.toISOString()}::timestamptz)`, aktualisiertAm: jetzt }).where(and(eq(dsgvoFrist.installation, installation), inArray(dsgvoFrist.anfrageRef, erledigt)));
  }
  const gespeichert = d.anfragen.length ? await db().select().from(dsgvoFrist).where(and(eq(dsgvoFrist.installation, installation), inArray(dsgvoFrist.anfrageRef, d.anfragen.map((a) => a.id)))) : [];
  const fristVon = new Map(gespeichert.map((g) => [g.anfrageRef, g.fristAm]));
  return d.anfragen
    .map((a) => {
      const fristAm = fristVon.get(a.id) ?? dsFristAm(a.eingang);
      const { stufe, tage } = dsFristStufe(fristAm, a.status === "erledigt", heute);
      return { id: a.id, art: a.art, eingang: a.eingang, status: a.status, kontoNummer: a.kontoNummer, identitaetGeprueft: a.identitaetGeprueft, unter14: a.unter14, fristAm, stufe, tage };
    })
    .sort((x, y) => Number(x.stufe === "erledigt") - Number(y.stufe === "erledigt") || x.fristAm.localeCompare(y.fristAm));
}

