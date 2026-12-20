import "server-only";
import { eq } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { db } from "@/lib/db";
import { googleLoeschung, termin, terminTeilnehmer } from "@/lib/db/schema";
import { EBENE_NAME, tagLang, tagVon, wienerZeit, type Ebene } from "@/lib/kalender-regeln";
import type { TerminEingabe } from "@/lib/kalender-schemas";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { NUR_IN_GOOGLE, schreibenPruefen, teilnehmerPruefen, terminZugang } from "./zugriff";

/**
 * Termine anlegen, ändern, löschen, Notizen speichern, „Aufgabe aus Notiz“. Jede Funktion prüft zuerst das Recht
 * (Kalender „voll“, nicht extern; Google-Termine sind nur in Google änderbar) und schreibt Anlegen, Ändern und Löschen
 * ins Protokoll. Nur Notizen stehen nicht im Protokoll (Arbeitsnotizen, kein Verwaltungsakt).
 */

const jetzt = () => new Date();

/** Aus den Feldern des Formulars Start und Ende als echte Zeitpunkte (Wiener Zeit). Ganztägig: Mitternacht bis Mitternacht nach dem letzten Tag. */
export function zeitraumAus(e: Pick<TerminEingabe, "datum" | "bisDatum" | "ganztag" | "start" | "ende">): { start: Date; ende: Date } {
  const letzter = e.bisDatum ?? e.datum;
  if (e.ganztag) return { start: wienerZeit(e.datum, "00:00"), ende: wienerZeit(tageDazu(letzter, 1), "00:00") };
  if (!e.start || !e.ende) throw new Eingabefehler("Bitte Start und Ende angeben.");
  const start = wienerZeit(e.datum, e.start), ende = wienerZeit(letzter, e.ende);
  if (ende <= start) throw new Eingabefehler("Das Ende muss nach dem Start liegen.");
  return { start, ende };
}

const kurz = (titel: string) => (titel.length > 60 ? `${titel.slice(0, 59)}…` : titel);

async function einladungMelden(z: Zugriff, titel: string, start: Date, id: string, neue: string[]): Promise<void> {
  for (const k of neue) {
    if (k === z.konto.id) continue;
    await benachrichtige(k, { art: "termin", text: `${z.konto.name} hat dich zu „${kurz(titel)}“ am ${tagLang(tagVon(start))} eingeladen.`, link: `/kalender?termin=${id}&tag=${tagVon(start)}` });
  }
}

export async function terminAnlegen(z: Zugriff, e: TerminEingabe): Promise<{ id: string }> {
  schreibenPruefen(z);
  const { start, ende } = zeitraumAus(e);
  const teilnehmer = await teilnehmerPruefen(e.teilnehmer);
  const id = await db().transaction(async (tx) => {
    const [t] = await tx.insert(termin).values({
      quelle: "hq", titel: e.titel.trim(), start, ende, ganztag: e.ganztag, ebene: e.ebene, wiederholung: e.wiederholung,
      erinnerungMin: e.erinnerungMin, notiz: e.notiz, erstellerId: z.konto.id,
    }).returning({ id: termin.id });
    if (!t) throw new Error("Termin wurde nicht angelegt.");
    if (teilnehmer.length > 0) await tx.insert(terminTeilnehmer).values(teilnehmer.map((kontoId) => ({ terminId: t.id, kontoId })));
    return t.id;
  });
  await protokolliere(z.akteur, "Termin angelegt", `${e.titel.trim()} (${tagLang(tagVon(start))}, ${EBENE_NAME[e.ebene as Ebene]})`, "kalender");
  await einladungMelden(z, e.titel.trim(), start, id, teilnehmer);
  return { id };
}

export async function terminAendern(z: Zugriff, id: string, e: TerminEingabe): Promise<void> {
  schreibenPruefen(z);
  const zug = await terminZugang(z, id);
  if (zug.zeile.quelle === "google") throw new Eingabefehler(NUR_IN_GOOGLE);
  if (!zug.darfAendern) throw new Eingabefehler("Diesen Termin darfst du nicht ändern.");
  const { start, ende } = zeitraumAus(e);
  const teilnehmer = await teilnehmerPruefen(e.teilnehmer);
  const neue = teilnehmer.filter((k) => !zug.teilnehmer.includes(k));
  await db().transaction(async (tx) => {
    await tx.update(termin).set({
      titel: e.titel.trim(), start, ende, ganztag: e.ganztag, ebene: e.ebene, wiederholung: e.wiederholung,
      erinnerungMin: e.erinnerungMin, notiz: e.notiz, geaendertAm: jetzt(),
    }).where(eq(termin.id, id));
    await tx.delete(terminTeilnehmer).where(eq(terminTeilnehmer.terminId, id));
    if (teilnehmer.length > 0) await tx.insert(terminTeilnehmer).values(teilnehmer.map((kontoId) => ({ terminId: id, kontoId })));
  });
  await protokolliere(z.akteur, "Termin geändert", `${e.titel.trim()} (${tagLang(tagVon(start))})`, "kalender");
  await einladungMelden(z, e.titel.trim(), start, id, neue);
}

export async function terminLoeschen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const zug = await terminZugang(z, id);
  if (zug.zeile.quelle === "google") throw new Eingabefehler(NUR_IN_GOOGLE);
  if (!zug.darfAendern) throw new Eingabefehler("Diesen Termin darfst du nicht löschen.");
  await db().transaction(async (tx) => {
    // Wurde er schon nach Google geschrieben, muss er dort beim nächsten Abgleich auch verschwinden
    if (zug.zeile.googleId && zug.zeile.erstellerId) await tx.insert(googleLoeschung).values({ kontoId: zug.zeile.erstellerId, googleId: zug.zeile.googleId });
    await tx.delete(termin).where(eq(termin.id, id));
  });
  await protokolliere(z.akteur, "Termin gelöscht", `${zug.zeile.titel} (${tagLang(tagVon(zug.zeile.start))})`, "kalender");
}

/** Meeting-Notizen speichern (bleiben am Termin, auch nach dem Schließen) */
export async function notizSpeichern(z: Zugriff, id: string, notiz: string): Promise<void> {
  schreibenPruefen(z);
  const zug = await terminZugang(z, id);
  if (zug.zeile.quelle === "google") throw new Eingabefehler(NUR_IN_GOOGLE);
  if (!zug.darfAendern) throw new Eingabefehler("Diese Notiz darfst du nicht ändern.");
  await db().update(termin).set({ notiz, geaendertAm: jetzt() }).where(eq(termin.id, id));
}

/**
 * „Aufgabe aus Notiz“: aus EINER Zeile der Meeting-Notiz wird eine Aufgabe (Status Eingang, Zuständig: wer sie anlegt oder
 * die gewählte Person). Braucht das Recht „Aufgaben“ (voll). Wer den Termin nicht sehen darf, kann keine Aufgabe daraus machen.
 */
export async function aufgabeAusNotiz(z: Zugriff, id: string, text: string, zustaendigId?: string | null): Promise<{ id: string; nummer: number }> {
  const zug = await terminZugang(z, id);
  pruefe(z, "aufgaben", "schreiben");
  const titel = text.replace(/^\s*(?:[-•*]|\d+[.)]|\[[ x]?\])\s*/i, "").trim();
  if (!titel) throw new Eingabefehler("Wähle eine Zeile aus der Notiz.");
  return aufgabeAnlegen(z, {
    titel,
    beschreibung: `Aus der Notiz zum Termin „${zug.zeile.titel}“ am ${tagLang(tagVon(zug.zeile.start))}.`,
    zustaendigId: zustaendigId === undefined ? z.konto.id : zustaendigId,
  });
}
