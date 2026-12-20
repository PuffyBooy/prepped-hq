import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { foerderung, frist } from "@/lib/db/schema";
import type { Unterlage } from "@/lib/db/schema-fristen";
import {
  ANTRAG_STATUS_NAME, ERINNERN_STANDARD, istAntragStatus, uebergangErlaubt, type AntragArt, type AntragStatus,
} from "@/lib/fristen-regeln";
import { protokolliere } from "@/lib/protokoll";
import type { Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { schreibenPruefen, verantwortlichPruefen } from "./zugriff";

/**
 * Anträge und Fristen anlegen, ändern, löschen. Jede Funktion prüft zuerst `schreibenPruefen` (Recht „Förderungen“ voll,
 * nicht extern) und schreibt die Aktion ins Protokoll (Anlegen, Status, Verantwortlich, Frist, Löschen). Nur Notizen und
 * das Abhaken von Unterlagen stehen nicht im Protokoll (Arbeitsnotizen, kein Verwaltungsakt).
 */

export const KEIN_EINTRAG = "Diesen Eintrag gibt es nicht mehr.";

const jetzt = () => new Date();

async function antragHolen(id: string) {
  const [a] = await db().select().from(foerderung).where(eq(foerderung.id, id));
  if (!a) throw new Eingabefehler(KEIN_EINTRAG);
  return a;
}

export type AntragNeu = {
  programm: string; stelle?: string; art?: AntragArt; status?: "idee" | "in_arbeit"; zustaendigId?: string | null;
  fristDatum?: string | null; fristTitel?: string;
};

export async function antragAnlegen(z: Zugriff, e: AntragNeu): Promise<{ id: string }> {
  schreibenPruefen(z);
  const programm = e.programm.trim();
  if (!programm) throw new Eingabefehler("Der Antrag braucht einen Namen.");
  const person = await verantwortlichPruefen(e.zustaendigId);
  const id = await db().transaction(async (tx) => {
    let fristId: string | null = null;
    if (e.fristDatum) {
      const [f] = await tx.insert(frist).values({ titel: e.fristTitel?.trim() || "Einreichung", datum: e.fristDatum, art: "antrag", zustId: person?.id ?? null, erinnernTage: [...ERINNERN_STANDARD] }).returning({ id: frist.id });
      fristId = f?.id ?? null;
    }
    const [a] = await tx.insert(foerderung).values({ programm, stelle: e.stelle?.trim() ?? "", art: e.art ?? "foerderung", status: e.status ?? "idee", zustaendigId: person?.id ?? null, fristId }).returning({ id: foerderung.id });
    if (!a) throw new Error("Antrag wurde nicht angelegt.");
    return a.id;
  });
  await protokolliere(z.akteur, e.status === "in_arbeit" ? "Antrag angelegt (In Arbeit)" : "Idee angelegt", programm, "foerderung");
  return { id };
}

export async function antragStatusSetzen(z: Zugriff, id: string, nach: AntragStatus): Promise<{ von: AntragStatus }> {
  schreibenPruefen(z);
  const a = await antragHolen(id);
  const von = istAntragStatus(a.status) ? a.status : "idee";
  if (von === nach) return { von };
  if (!uebergangErlaubt(von, nach)) throw new Eingabefehler(`Von „${ANTRAG_STATUS_NAME[von]}“ geht es nicht direkt zu „${ANTRAG_STATUS_NAME[nach]}“.`);
  await db().update(foerderung).set({ status: nach, geaendertAm: jetzt() }).where(eq(foerderung.id, id));
  await protokolliere(z.akteur, "Antrag-Status geändert", `${a.programm}: ${ANTRAG_STATUS_NAME[von]} → ${ANTRAG_STATUS_NAME[nach]}`, "foerderung");
  return { von };
}

export type AntragFelder = {
  programm?: string; stelle?: string; art?: AntragArt; betrag?: string; ergebnis?: string; notizen?: string; zustaendigId?: string | null;
  unterlagen?: Unterlage[]; fristDatum?: string | null; fristTitel?: string; erinnernTage?: number[];
};

export async function antragAendern(z: Zugriff, id: string, f: AntragFelder): Promise<void> {
  schreibenPruefen(z);
  const a = await antragHolen(id);
  const set: Partial<typeof foerderung.$inferInsert> = {};
  const saetze: string[] = [];
  if (f.programm !== undefined && f.programm.trim() && f.programm.trim() !== a.programm) { set.programm = f.programm.trim(); saetze.push("Name"); }
  if (f.stelle !== undefined && f.stelle !== a.stelle) { set.stelle = f.stelle; saetze.push("Förderstelle"); }
  if (f.art !== undefined && f.art !== a.art) { set.art = f.art; saetze.push("Art"); }
  if (f.betrag !== undefined && f.betrag !== a.betrag) { set.betrag = f.betrag; saetze.push("Betrag"); }
  if (f.ergebnis !== undefined && f.ergebnis !== a.ergebnis) { set.ergebnis = f.ergebnis; saetze.push("Ergebnis"); }
  if (f.notizen !== undefined && f.notizen !== a.notizen) set.notizen = f.notizen;
  if (f.unterlagen !== undefined) set.unterlagenJson = f.unterlagen.map((u) => ({ t: u.t.trim(), ok: u.ok }));

  let person: string | null | undefined;
  if (f.zustaendigId !== undefined && f.zustaendigId !== a.zustaendigId) {
    person = (await verantwortlichPruefen(f.zustaendigId))?.id ?? null;
    set.zustaendigId = person;
    saetze.push("Verantwortlich");
  }

  const fristFeldGesetzt = f.fristDatum !== undefined || f.fristTitel !== undefined || f.erinnernTage !== undefined;
  await db().transaction(async (tx) => {
    if (fristFeldGesetzt) {
      if (f.fristDatum === null) {
        // Frist entfernen (der Antrag bleibt)
        if (a.fristId) {
          set.fristId = null;
          await tx.update(foerderung).set({ fristId: null }).where(eq(foerderung.id, id));
          await tx.delete(frist).where(eq(frist.id, a.fristId));
          saetze.push("Frist entfernt");
        }
      } else if (a.fristId) {
        const fs: Partial<typeof frist.$inferInsert> = {};
        if (f.fristDatum !== undefined) fs.datum = f.fristDatum;
        if (f.fristTitel !== undefined) fs.titel = f.fristTitel;
        if (f.erinnernTage !== undefined) fs.erinnernTage = [...new Set(f.erinnernTage)].sort((x, y) => y - x);
        if (Object.keys(fs).length > 0) {
          await tx.update(frist).set({ ...fs, geaendertAm: jetzt() }).where(eq(frist.id, a.fristId));
          if (f.fristDatum !== undefined) saetze.push("Frist");
        }
      } else if (f.fristDatum) {
        const [neu] = await tx.insert(frist).values({ titel: f.fristTitel?.trim() || "Einreichung", datum: f.fristDatum, art: "antrag", zustId: person !== undefined ? person : a.zustaendigId, erinnernTage: f.erinnernTage ?? [...ERINNERN_STANDARD] }).returning({ id: frist.id });
        set.fristId = neu?.id ?? null;
        saetze.push("Frist");
      } else if (f.fristTitel !== undefined || f.erinnernTage !== undefined) {
        throw new Eingabefehler("Lege zuerst ein Datum für die Frist fest.");
      }
    }
    // Die Frist eines Antrags gehört der Person, die den Antrag verantwortet
    if (person !== undefined && a.fristId && set.fristId !== null) await tx.update(frist).set({ zustId: person, geaendertAm: jetzt() }).where(eq(frist.id, a.fristId));
    if (Object.keys(set).length > 0) await tx.update(foerderung).set({ ...set, geaendertAm: jetzt() }).where(eq(foerderung.id, id));
  });
  if (saetze.length > 0) await protokolliere(z.akteur, "Antrag bearbeitet", `${set.programm ?? a.programm}: ${saetze.join(", ")}`, "foerderung");
}

/** „Verwerfen“ bei einer Idee: nur Ideen, sonst wäre ein laufender Antrag mit einem Klick weg */
export async function ideeVerwerfen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const a = await antragHolen(id);
  if (a.status !== "idee") throw new Eingabefehler("Nur eine Idee lässt sich verwerfen.");
  await antragEntfernen(id, a.fristId);
  await protokolliere(z.akteur, "Idee verworfen", a.programm, "foerderung");
}

export async function antragLoeschen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const a = await antragHolen(id);
  await antragEntfernen(id, a.fristId);
  await protokolliere(z.akteur, "Antrag gelöscht", `${a.programm} (${ANTRAG_STATUS_NAME[istAntragStatus(a.status) ? a.status : "idee"]})`, "foerderung");
}

async function antragEntfernen(id: string, fristId: string | null): Promise<void> {
  await db().transaction(async (tx) => {
    await tx.delete(foerderung).where(eq(foerderung.id, id));
    if (fristId) await tx.delete(frist).where(eq(frist.id, fristId));
  });
}

export type FristNeu = { titel: string; datum: string; zustId?: string | null; erinnernTage?: number[] };

export async function fristAnlegen(z: Zugriff, e: FristNeu): Promise<{ id: string }> {
  schreibenPruefen(z);
  const person = await verantwortlichPruefen(e.zustId);
  const [f] = await db().insert(frist).values({ titel: e.titel.trim(), datum: e.datum, art: "termin", zustId: person?.id ?? null, erinnernTage: [...new Set(e.erinnernTage ?? ERINNERN_STANDARD)].sort((x, y) => y - x) }).returning({ id: frist.id });
  if (!f) throw new Error("Frist wurde nicht angelegt.");
  await protokolliere(z.akteur, "Frist angelegt", `${e.titel.trim()} (${e.datum.split("-").reverse().join(".")})`, "foerderung");
  return { id: f.id };
}

export type FristFelder = { titel?: string; datum?: string; zustId?: string | null; erinnernTage?: number[]; erledigt?: boolean };

export async function fristAendern(z: Zugriff, id: string, f: FristFelder): Promise<void> {
  schreibenPruefen(z);
  const [alt] = await db().select().from(frist).where(eq(frist.id, id));
  if (!alt) throw new Eingabefehler(KEIN_EINTRAG);
  const set: Partial<typeof frist.$inferInsert> = {};
  const saetze: string[] = [];
  if (f.titel !== undefined && f.titel.trim() && f.titel.trim() !== alt.titel) { set.titel = f.titel.trim(); saetze.push("Titel"); }
  if (f.datum !== undefined && f.datum !== alt.datum) { set.datum = f.datum; saetze.push("Datum"); }
  if (f.erinnernTage !== undefined) set.erinnernTage = [...new Set(f.erinnernTage)].sort((x, y) => y - x);
  if (f.erledigt !== undefined && f.erledigt !== alt.erledigt) { set.erledigt = f.erledigt; saetze.push(f.erledigt ? "erledigt" : "wieder offen"); }
  let person: string | null | undefined;
  if (f.zustId !== undefined && f.zustId !== alt.zustId) {
    person = (await verantwortlichPruefen(f.zustId))?.id ?? null;
    set.zustId = person;
    saetze.push("Verantwortlich");
  }
  if (Object.keys(set).length === 0) return;
  await db().transaction(async (tx) => {
    await tx.update(frist).set({ ...set, geaendertAm: jetzt() }).where(eq(frist.id, id));
    // gehört die Frist zu einem Antrag, bleibt die Verantwortung gleich
    if (person !== undefined) await tx.update(foerderung).set({ zustaendigId: person, geaendertAm: jetzt() }).where(eq(foerderung.fristId, id));
  });
  if (saetze.length > 0) await protokolliere(z.akteur, "Frist bearbeitet", `${set.titel ?? alt.titel}: ${saetze.join(", ")}`, "foerderung");
}

export async function fristLoeschen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const [alt] = await db().select().from(frist).where(eq(frist.id, id));
  if (!alt) throw new Eingabefehler(KEIN_EINTRAG);
  await db().delete(frist).where(eq(frist.id, id));
  await protokolliere(z.akteur, "Frist gelöscht", `${alt.titel} (${alt.datum.split("-").reverse().join(".")})`, "foerderung");
}
