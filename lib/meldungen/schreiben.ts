import "server-only";
import { and, eq } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { kennzahlSpeicher, konto, meldungBearbeitung, rolle } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { meldungenLesen, preppedAktionV2, preppedEingerichtet } from "@/lib/integrationen/prepped";
import { inhaltAnsehenEingabe, meldungEntscheidenEingabe, meldungIdEingabe, meldungZustaendigEingabe } from "@/lib/bereiche-schemas";
import { ENTSCHEIDUNG_NAME, fristStand, meldungenSortieren } from "@/lib/meldungen-regeln";
import { speicherSchluessel } from "@/lib/zahlen/speicher";
import { personenMitRecht } from "@/lib/personen";
import { protokolliere } from "@/lib/protokoll";
import type { Meldung } from "@/lib/prepped-vertrag";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { meldungAusSpeicher, MELDUNGEN_SCHLUESSEL, wer } from "./lesen";

/**
 * Meldungen entscheiden. Reihenfolge, immer gleich (wie lib/nutzer/aktionen.ts):
 * 1. Eingabe prüfen (zod)  2. Recht am Server („Meldungen“ voll)  3. Prepped muss verbunden sein  4. Meldung frisch von Prepped holen
 * 5. Entscheidung über die Aktions-Schnittstelle (Prepped schreibt sie in SEIN Protokoll, mit Akteur und Grund)  6. HQ-Protokoll.
 * Das HQ zeigt nie einen Inhalt. „Inhalt ansehen“ öffnet nur den Verweis in den Prepped-Admin, mit Grund im HQ-Protokoll.
 */

/** Eine Zeile `meldung_bearbeitung` der AKTIVEN Installation (Prepped-IDs aus zwei Installationen können gleich sein) */
const bearbeitungVon = (ref: string) => and(eq(meldungBearbeitung.installation, aktiveInstallation()), eq(meldungBearbeitung.preppedMeldungRef, ref));

const keinPrepped = () => { if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Hier ist nichts ausgeführt worden."); };

async function frisch(z: Zugriff, ref: string): Promise<Meldung> {
  const a = await meldungenLesen(wer(z));
  if (a.zustand !== "ok") throw new Eingabefehler(`Die Meldung konnte nicht geladen werden: ${a.zustand === "fehler" ? a.grund : "Prepped ist nicht verbunden."}`);
  const m = a.daten.meldungen.find((x) => x.id === ref);
  if (!m) throw new Eingabefehler("Diese Meldung gibt es nicht mehr.");
  return m;
}

async function speicherLeeren(): Promise<void> {
  // nur echte Stände löschen (Beispieldaten bleiben), die nächste Ansicht holt neu
  await db().delete(kennzahlSpeicher).where(and(eq(kennzahlSpeicher.schluessel, speicherSchluessel(MELDUNGEN_SCHLUESSEL)), eq(kennzahlSpeicher.beispiel, false)));
}

export async function zeileSicherstellen(m: Pick<Meldung, "id" | "nummer" | "gemeldetAm">): Promise<void> {
  await db().insert(meldungBearbeitung).values({ installation: aktiveInstallation(), preppedMeldungRef: m.id, nummer: m.nummer, gemeldetAm: new Date(m.gemeldetAm) }).onConflictDoNothing({ target: [meldungBearbeitung.installation, meldungBearbeitung.preppedMeldungRef] });
}

export async function uebernehmen(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ nummer: string }> {
  const p = meldungIdEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler("Die Meldung fehlt.");
  pruefe(z, "meldungen", "schreiben");
  keinPrepped();
  const m = (await meldungAusSpeicher(p.data.meldungId)) ?? (await frisch(z, p.data.meldungId));
  if (m.status === "entschieden") throw new Eingabefehler("Diese Meldung ist schon entschieden.");
  await zeileSicherstellen(m);
  const [b] = await db().select().from(meldungBearbeitung).where(bearbeitungVon(m.id));
  if (b?.entscheidung) throw new Eingabefehler("Diese Meldung ist schon entschieden.");
  if (b?.zustId && b.zustId !== z.konto.id) {
    const [k] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, b.zustId));
    throw new Eingabefehler(`${k?.name ?? "Jemand anderes"} hat diese Meldung schon übernommen.`);
  }
  await db().update(meldungBearbeitung).set({ zustId: z.konto.id, uebernommenAm: jetzt }).where(bearbeitungVon(m.id));
  await protokolliere(z.akteur, "Meldung übernommen", m.nummer, "meldung");
  return { nummer: m.nummer };
}

/** „Nächste Meldung übernehmen“: die dringendste, die noch niemand hat */
export async function naechsteUebernehmen(z: Zugriff): Promise<{ meldungId: string; nummer: string } | null> {
  pruefe(z, "meldungen", "schreiben");
  keinPrepped();
  const a = await meldungenLesen(wer(z));
  if (a.zustand !== "ok") throw new Eingabefehler("Die Meldungen konnten nicht geladen werden.");
  const bearb = await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.installation, aktiveInstallation()));
  const vergeben = new Set(bearb.filter((b) => b.zustId || b.entscheidung).map((b) => b.preppedMeldungRef));
  const m = meldungenSortieren(a.daten.meldungen).find((x) => x.status !== "entschieden" && !vergeben.has(x.id));
  if (!m) return null;
  await uebernehmen(z, { meldungId: m.id });
  return { meldungId: m.id, nummer: m.nummer };
}

export async function zustaendigSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = meldungZustaendigEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler("Die Eingabe stimmt nicht.");
  pruefe(z, "meldungen", "schreiben");
  keinPrepped();
  if (p.data.zustId && !(await personenMitRecht("meldungen", "schreiben")).some((x) => x.id === p.data.zustId)) throw new Eingabefehler("Diese Person darf Meldungen nicht bearbeiten.");
  const m = (await meldungAusSpeicher(p.data.meldungId)) ?? (await frisch(z, p.data.meldungId));
  await zeileSicherstellen(m);
  await db().update(meldungBearbeitung).set({ zustId: p.data.zustId, uebernommenAm: p.data.zustId ? new Date() : null }).where(bearbeitungVon(m.id));
  await protokolliere(z.akteur, p.data.zustId ? "Meldung zugewiesen" : "Zuweisung einer Meldung entfernt", m.nummer, "meldung");
}

/**
 * „Inhalt ansehen (wird protokolliert)“: Das HQ holt KEINEN Inhalt. Es gibt nur den Pfad in den Prepped-Admin frei und schreibt Person,
 * Zeit und Grund ins HQ-Protokoll. Dort entscheidet der Prepped-Admin über die Anzeige und protokolliert selbst.
 */
export async function inhaltAnsehen(z: Zugriff, roh: unknown): Promise<{ adminPfad: string }> {
  const p = inhaltAnsehenEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  pruefe(z, "meldungen", "schreiben");
  keinPrepped();
  const m = (await meldungAusSpeicher(p.data.meldungId)) ?? (await frisch(z, p.data.meldungId));
  await protokolliere(z.akteur, "Inhalt einer Meldung zur Ansicht freigegeben (Prepped-Admin)", `${m.nummer}: ${p.data.grund}`, "meldung");
  return { adminPfad: m.adminPfad };
}

export async function entscheiden(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ hinweis: string }> {
  const p = meldungEntscheidenEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const e = p.data;
  pruefe(z, "meldungen", "schreiben");
  keinPrepped();
  const m = await frisch(z, e.meldungId);
  if (m.status === "entschieden") throw new Eingabefehler("Diese Meldung ist schon entschieden.");
  await zeileSicherstellen(m);
  const ziel = `${m.nummer} (${m.art})`;
  const r = await preppedAktionV2("meldung-entscheiden", { meldungId: e.meldungId, entscheidung: e.entscheidung, grund: e.grund, antwort: e.antwort }, wer(z));
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, `Entscheidung „${ENTSCHEIDUNG_NAME[e.entscheidung]}“ fehlgeschlagen`, ziel, "meldung");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat die Entscheidung nicht ausgeführt: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  await db().update(meldungBearbeitung).set({ entscheidung: e.entscheidung, entschiedenAm: jetzt, entschiedenVon: z.konto.id, grund: e.grund ?? null, zustId: z.konto.id })
    .where(bearbeitungVon(m.id));
  const frist = fristStand(m.gemeldetAm, false, jetzt);
  await protokolliere(z.akteur, `Meldung entschieden: ${ENTSCHEIDUNG_NAME[e.entscheidung]}`, e.grund ? `${ziel}: ${e.grund}${frist.stufe === "ueberfaellig" ? " (nach Fristende)" : ""}` : ziel, "meldung");
  await speicherLeeren();
  return { hinweis: `${m.nummer}: ${ENTSCHEIDUNG_NAME[e.entscheidung]}.${e.antwort ? " Die Antwort geht als Mitteilung in der App raus." : ""}` };
}

/** „Alex im Chat informieren“: Benachrichtigung an alle Owner (Notfall: strafbare Inhalte). Nichts wird weitergeleitet. */
export async function notfallMelden(z: Zugriff, roh: unknown): Promise<{ empfaenger: number }> {
  const p = meldungIdEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler("Die Meldung fehlt.");
  pruefe(z, "meldungen", "schreiben");
  const m = (await meldungAusSpeicher(p.data.meldungId)) ?? (preppedEingerichtet() ? await frisch(z, p.data.meldungId) : null);
  if (!m) throw new Eingabefehler("Diese Meldung gibt es nicht (oder Prepped ist nicht verbunden).");
  const owner = await db().select({ id: konto.id }).from(konto).innerJoin(rolle, eq(rolle.id, konto.rolleId)).where(and(eq(rolle.schluessel, "owner"), eq(konto.status, "aktiv")));
  for (const o of owner) await benachrichtige(o.id, { art: "alarm", text: `Notfall in Meldung ${m.nummer}: ${z.konto.name} meldet einen möglicherweise strafbaren Inhalt. Bitte sofort ansehen.`, link: "/meldungen" });
  await protokolliere(z.akteur, "Notfall gemeldet (mögliche strafbare Inhalte)", m.nummer, "meldung");
  return { empfaenger: owner.length };
}
