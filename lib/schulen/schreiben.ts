import "server-only";
import { and, eq } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { aufgabe, frist, postfachGespraech, schuleAnfrageEntscheidung, schuleKontakt, schuleVerlauf } from "@/lib/db/schema";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { aktiveInstallation, externIdMitPraefix } from "@/lib/integrationen/installationen";
import { preppedAktionV2, preppedEingerichtet, schulAnfragenLesen, schulZugaengeLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { anfrageAblehnenEingabe, anfrageIdEingabe, anfrageZuweisenEingabe, schrittEingabe, schuleIdEingabe, schuleNeuEingabe, schuleStatusEingabe, schuleZustaendigEingabe, verlaufEingabe, zugangVerlaengernEingabe } from "@/lib/bereiche-schemas";
import { personenMitRecht } from "@/lib/personen";
import { protokolliere } from "@/lib/protokoll";
import type { SchulAnfrage } from "@/lib/prepped-vertrag";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { ERSTER_SCHRITT, erstKontaktBis, lizenzVerlaengern, SCHRITT_ERINNERN_TAGE, SCHUL_STATUS_NAME, type SchulStatus } from "@/lib/schulen-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { kennzahlSpeicher } from "@/lib/db/schema";
import { speicherSchluessel } from "@/lib/zahlen/speicher";
import { ZUGAENGE_SCHLUESSEL } from "./lesen";

/**
 * Schul-CRM schreiben. Jede Funktion: Eingabe prüfen (zod), Recht „Schulen“ voll am Server, Protokoll (Art „schule“).
 * Der nächste Schritt hängt an einer normalen Frist (Tabelle `frist`): Erinnerung am Vortag und am Tag selbst über den vorhandenen
 * Worker (lib/fristen/erinnern.ts), sichtbar auch auf Heute. Die Anfragen aus Prepped werden nur gelesen, nie dort verändert.
 */

const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });
const fehlerAus = (p: { error: { issues: { message: string }[] } }) => new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");

/** Eine Entscheidung zu einer Anfrage der AKTIVEN Installation (Anfrage-IDs aus zwei Installationen können gleich sein) */
const entscheidungVon = (anfrageId: string) => and(eq(schuleAnfrageEntscheidung.installation, aktiveInstallation()), eq(schuleAnfrageEntscheidung.anfrageRef, anfrageId));

async function verlauf(schuleId: string, autorId: string | null, art: string, text: string): Promise<void> {
  await db().insert(schuleVerlauf).values({ schuleKontaktId: schuleId, art, text, autorId });
}

async function schuleHolen(id: string) {
  const [s] = await db().select().from(schuleKontakt).where(and(eq(schuleKontakt.id, id), eq(schuleKontakt.installation, aktiveInstallation())));
  if (!s) throw new Eingabefehler("Diese Schule gibt es nicht mehr.");
  return s;
}

async function zustaendigePruefen(zustId: string | null | undefined): Promise<string | null> {
  if (!zustId) return null;
  if (!(await personenMitRecht("schulen", "lesen")).some((p) => p.id === zustId)) throw new Eingabefehler("Diese Person hat keinen Zugang zu Schulen.");
  return zustId;
}

/** Schritt + Fälligkeit als Frist anlegen oder aktualisieren (Erinnerung über die vorhandene Fristen-Logik) */
async function fristSetzen(s: { id: string; name: string; fristId: string | null }, schritt: string, faellig: string, zustId: string | null): Promise<string> {
  const titel = `Schule ${s.name}: ${schritt}`.slice(0, 200);
  if (s.fristId) {
    await db().update(frist).set({ titel, datum: faellig, zustId, erledigt: false, erinnernTage: [...SCHRITT_ERINNERN_TAGE], geaendertAm: new Date() }).where(eq(frist.id, s.fristId));
    return s.fristId;
  }
  const [f] = await db().insert(frist).values({ titel, datum: faellig, art: "termin", zustId, erinnernTage: [...SCHRITT_ERINNERN_TAGE] }).returning({ id: frist.id });
  if (!f) throw new Error("Frist wurde nicht angelegt.");
  return f.id;
}

export async function schuleAnlegen(z: Zugriff, roh: unknown, extra: { schulAnfrageId?: string; preppedSchuleId?: string | null; postfachGespraechId?: string | null; zustId?: string | null } = {}, jetzt: Date = new Date()): Promise<{ id: string }> {
  const p = schuleNeuEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const e = p.data;
  const zustId = (await zustaendigePruefen(extra.zustId === undefined ? z.konto.id : extra.zustId)) ?? null;
  const [s] = await db().insert(schuleKontakt).values({
    installation: aktiveInstallation(), name: e.name, ort: e.ort, schulform: e.schulform, bundesland: e.bundesland, ansprechperson: e.ansprechperson, funktion: e.funktion, kontaktMail: e.kontaktMail,
    quelle: e.quelle, status: "angefragt", zustId, schulAnfrageId: extra.schulAnfrageId ?? null, preppedSchuleId: extra.preppedSchuleId ?? null, postfachGespraechId: extra.postfachGespraechId ?? null,
  }).returning({ id: schuleKontakt.id });
  if (!s) throw new Error("Schule wurde nicht angelegt.");
  const bis = erstKontaktBis(wienerTag(jetzt));
  const fristId = await fristSetzen({ id: s.id, name: e.name, fristId: null }, ERSTER_SCHRITT, bis, zustId);
  await db().update(schuleKontakt).set({ naechsterSchritt: ERSTER_SCHRITT, faellig: bis, fristId }).where(eq(schuleKontakt.id, s.id));
  await verlauf(s.id, z.konto.id, "system", extra.schulAnfrageId ? "Aus einer Anfrage in Prepped übernommen." : "Schule angelegt.");
  await protokolliere(z.akteur, extra.schulAnfrageId ? "Schule aus Prepped-Anfrage angelegt" : "Schule angelegt", e.name, "schule");
  return { id: s.id };
}

// ---------- Anfragen aus Prepped (nur lesen; hier wird nur im HQ vermerkt, was wir damit tun) ----------

async function anfrageHolen(z: Zugriff, anfrageId: string): Promise<SchulAnfrage> {
  if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Hier ist nichts übernommen worden.");
  const a = await schulAnfragenLesen(wer(z));
  if (a.zustand !== "ok") throw new Eingabefehler(`Die Anfragen konnten nicht geladen werden: ${a.zustand === "fehler" ? a.grund : "Prepped ist nicht verbunden."}`);
  const r = a.daten.anfragen.find((x) => x.id === anfrageId);
  if (!r) throw new Eingabefehler("Diese Anfrage gibt es nicht mehr.");
  return r;
}

export async function anfrageUebernehmen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  const p = anfrageIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const a = await anfrageHolen(z, p.data.anfrageId);
  const [alt] = await db().select().from(schuleAnfrageEntscheidung).where(entscheidungVon(a.id));
  if (alt?.entscheidung === "uebernommen") throw new Eingabefehler("Diese Anfrage ist schon übernommen.");
  const [g] = await db().select({ id: postfachGespraech.id }).from(postfachGespraech).where(and(eq(postfachGespraech.quelle, "prepped_schule"), eq(postfachGespraech.externId, externIdMitPraefix(a.id))));
  const [vorhanden] = a.preppedSchuleId ? await db().select({ id: schuleKontakt.id }).from(schuleKontakt).where(and(eq(schuleKontakt.installation, aktiveInstallation()), eq(schuleKontakt.preppedSchuleId, a.preppedSchuleId))) : [];
  const { id } = await schuleAnlegen(z, {
    name: a.schule, ort: a.ort, schulform: a.schulform, bundesland: a.bundesland, ansprechperson: a.ansprechperson, funktion: a.funktion, kontaktMail: a.kontaktMail, quelle: "formular",
  }, { schulAnfrageId: a.id, preppedSchuleId: vorhanden ? null : a.preppedSchuleId, postfachGespraechId: g?.id ?? null, zustId: alt?.zustId ?? z.konto.id });
  if (a.nachricht) await verlauf(id, z.konto.id, "notiz", `Nachricht aus der Anfrage: ${a.nachricht}`);
  const werte = { entscheidung: "uebernommen", schuleKontaktId: id, vonId: z.konto.id, am: new Date() };
  await db().insert(schuleAnfrageEntscheidung).values({ installation: aktiveInstallation(), anfrageRef: a.id, ...werte }).onConflictDoUpdate({ target: [schuleAnfrageEntscheidung.installation, schuleAnfrageEntscheidung.anfrageRef], set: werte });
  return { id };
}

export async function anfrageZuweisen(z: Zugriff, roh: unknown): Promise<void> {
  const p = anfrageZuweisenEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const zustId = await zustaendigePruefen(p.data.zustId);
  const werte = { zustId, vonId: z.konto.id, am: new Date() };
  await db().insert(schuleAnfrageEntscheidung).values({ installation: aktiveInstallation(), anfrageRef: p.data.anfrageId, entscheidung: "offen", ...werte }).onConflictDoUpdate({ target: [schuleAnfrageEntscheidung.installation, schuleAnfrageEntscheidung.anfrageRef], set: werte });
  await protokolliere(z.akteur, zustId ? "Schul-Anfrage zugewiesen" : "Zuweisung einer Schul-Anfrage entfernt", `Anfrage ${p.data.anfrageId}`, "schule");
}

export async function anfrageAblehnen(z: Zugriff, roh: unknown): Promise<void> {
  const p = anfrageAblehnenEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const werte = { entscheidung: "abgelehnt", grund: p.data.grund, vonId: z.konto.id, am: new Date() };
  await db().insert(schuleAnfrageEntscheidung).values({ installation: aktiveInstallation(), anfrageRef: p.data.anfrageId, ...werte }).onConflictDoUpdate({ target: [schuleAnfrageEntscheidung.installation, schuleAnfrageEntscheidung.anfrageRef], set: werte });
  await protokolliere(z.akteur, "Schul-Anfrage abgelehnt", `Anfrage ${p.data.anfrageId}: ${p.data.grund}`, "schule");
}

export async function ablehnenRueckgaengig(z: Zugriff, roh: unknown): Promise<void> {
  const p = anfrageIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  await db().delete(schuleAnfrageEntscheidung).where(and(entscheidungVon(p.data.anfrageId), eq(schuleAnfrageEntscheidung.entscheidung, "abgelehnt")));
  await protokolliere(z.akteur, "Ablehnung einer Schul-Anfrage zurückgenommen", `Anfrage ${p.data.anfrageId}`, "schule");
}

// ---------- Schule bearbeiten ----------

export async function statusSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = schuleStatusEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  if (s.status === p.data.status) return;
  const von = SCHUL_STATUS_NAME[s.status as SchulStatus] ?? s.status;
  await db().update(schuleKontakt).set({ status: p.data.status, geaendertAm: new Date() }).where(eq(schuleKontakt.id, s.id));
  await verlauf(s.id, z.konto.id, "status", `Status: ${von} → ${SCHUL_STATUS_NAME[p.data.status]}`);
  await protokolliere(z.akteur, `Schul-Status geändert (${von} → ${SCHUL_STATUS_NAME[p.data.status]})`, s.name, "schule");
}

export async function zustaendigSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = schuleZustaendigEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  const zustId = await zustaendigePruefen(p.data.zustId);
  await db().update(schuleKontakt).set({ zustId, geaendertAm: new Date() }).where(eq(schuleKontakt.id, s.id));
  if (s.fristId) await db().update(frist).set({ zustId }).where(eq(frist.id, s.fristId));
  await protokolliere(z.akteur, zustId ? "Schule zugewiesen" : "Zuweisung einer Schule entfernt", s.name, "schule");
}

export async function verlaufHinzufuegen(z: Zugriff, roh: unknown): Promise<void> {
  const p = verlaufEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  await verlauf(s.id, z.konto.id, p.data.art, p.data.text);
  await db().update(schuleKontakt).set({ geaendertAm: new Date() }).where(eq(schuleKontakt.id, s.id));
}

export async function schrittSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = schrittEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  const zustId = (await zustaendigePruefen(p.data.zustId === undefined ? z.konto.id : p.data.zustId)) ?? null;
  const fristId = await fristSetzen(s, p.data.schritt, p.data.faellig, zustId);
  await db().update(schuleKontakt).set({ naechsterSchritt: p.data.schritt, faellig: p.data.faellig, fristId, zustId: zustId ?? s.zustId, geaendertAm: new Date() }).where(eq(schuleKontakt.id, s.id));
  await verlauf(s.id, z.konto.id, "system", `Nächster Schritt: ${p.data.schritt} (fällig ${p.data.faellig.split("-").reverse().join(".")})`);
  await protokolliere(z.akteur, "Nächster Schritt einer Schule gesetzt", `${s.name}: ${p.data.schritt}`, "schule");
}

export async function schrittErledigen(z: Zugriff, roh: unknown): Promise<void> {
  const p = schuleIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  if (!s.naechsterSchritt) return;
  if (s.fristId) await db().update(frist).set({ erledigt: true }).where(eq(frist.id, s.fristId));
  await db().update(schuleKontakt).set({ naechsterSchritt: "", faellig: null, geaendertAm: new Date() }).where(eq(schuleKontakt.id, s.id));
  await verlauf(s.id, z.konto.id, "system", `Schritt erledigt: ${s.naechsterSchritt}`);
}

/** „Aufgabe anlegen“ aus einer Schule: PRE-Aufgabe, verknüpft über quelle = schule */
export async function aufgabeAusSchule(z: Zugriff, roh: unknown): Promise<{ id: string; nummer: number }> {
  const p = schuleIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  const s = await schuleHolen(p.data.schuleId);
  const neu = await aufgabeAnlegen(z, {
    titel: `Schule ${s.name}: ${s.naechsterSchritt || "nachfassen"}`.slice(0, 160),
    beschreibung: `Aus dem Schul-CRM (${s.name}, ${s.ort}).`, zustaendigId: z.konto.id, frist: s.faellig ?? undefined,
  });
  await db().update(aufgabe).set({ quelle: "schule", quelleId: s.id }).where(eq(aufgabe.id, neu.id));
  await verlauf(s.id, z.konto.id, "system", `Aufgabe PRE-${neu.nummer} angelegt.`);
  await protokolliere(z.akteur, "Aufgabe aus Schule angelegt", `${s.name}: PRE-${neu.nummer}`, "schule");
  return neu;
}

/**
 * „Zugang verlängern“ (Schul-Zugänge): +6 Monate, höchstens bis 31.8.2028, über die Aktions-Schnittstelle von Prepped. Das HQ rechnet das
 * neue Datum selbst aus (lib/schulen-regeln.ts) und schickt es mit; Prepped muss alles über dem Höchstdatum ablehnen.
 */
export async function zugangVerlaengern(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ hinweis: string }> {
  const p = zugangVerlaengernEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "schulen", "schreiben");
  if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Der Zugang wurde nicht verlängert.");
  const a = await schulZugaengeLesen(wer(z));
  if (a.zustand !== "ok") throw new Eingabefehler(`Die Zugänge konnten nicht geladen werden: ${a.zustand === "fehler" ? a.grund : "Prepped ist nicht verbunden."}`);
  const sch = a.daten.schulen.find((x) => x.id === p.data.preppedSchuleId);
  if (!sch) throw new Eingabefehler("Diesen Zugang gibt es nicht mehr.");
  const v = lizenzVerlaengern(sch.lizenzBis, wienerTag(jetzt));
  if (!v.moeglich) throw new Eingabefehler(v.grund);
  const r = await preppedAktionV2("schul-zugang-verlaengern", { schuleId: sch.id, lizenzBis: v.neu }, wer(z));
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, "Schul-Zugang verlängern fehlgeschlagen", sch.name, "schule");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat den Zugang nicht verlängert: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  const neu = r.daten.lizenzBis ?? v.neu;
  await protokolliere(z.akteur, "Schul-Zugang verlängert", `${sch.name}: bis ${neu.split("-").reverse().join(".")}${v.gekappt ? " (Höchstdauer erreicht)" : ""}`, "schule");
  const [crm] = await db().select({ id: schuleKontakt.id }).from(schuleKontakt).where(and(eq(schuleKontakt.installation, aktiveInstallation()), eq(schuleKontakt.preppedSchuleId, sch.id)));
  if (crm) await verlauf(crm.id, z.konto.id, "system", `Zugang verlängert bis ${neu.split("-").reverse().join(".")}.`);
  await db().delete(kennzahlSpeicher).where(and(eq(kennzahlSpeicher.schluessel, speicherSchluessel(ZUGAENGE_SCHLUESSEL)), eq(kennzahlSpeicher.beispiel, false)));
  return { hinweis: `Zugang von ${sch.name} verlängert bis ${neu.split("-").reverse().join(".")}.` };
}
