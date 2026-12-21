import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { kennzahlSpeicher } from "@/lib/db/schema";
import { preppedAktionV2, preppedEingerichtet, umfragenLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { umfrageFormEingabe, umfrageStatusEingabe, umfrageWunschEingabe } from "@/lib/bereiche-schemas";
import { UMFRAGE_REGELN } from "@/lib/prepped-vertrag";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { wunschAusUmfrage } from "@/lib/roadmap/schreiben";
import { Eingabefehler } from "@/lib/team/fehler";
import { statusWechselErlaubt, UMFRAGE_STATUS_NAME, umfragePruefen } from "@/lib/umfragen-regeln";
import { speicherSchluessel } from "@/lib/zahlen/speicher";
import { UMFRAGEN_SCHLUESSEL } from "./lesen";

const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });
const keinPrepped = () => { if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Hier ist nichts angelegt oder geändert worden."); };
const speicherLeeren = () => db().delete(kennzahlSpeicher).where(and(eq(kennzahlSpeicher.schluessel, speicherSchluessel(UMFRAGEN_SCHLUESSEL)), eq(kennzahlSpeicher.beispiel, false)));

/**
 * Neue Umfrage. DIE REGELN GEHÖREN DEM SERVER: Mindestalter 14, nur mit Zustimmung, anonym, Löschung nach 12 Monaten und die Sperre
 * „eine Umfrage pro Person in 14 Tagen“ werden hier fest eingesetzt (`UMFRAGE_REGELN`), egal was der Browser schickt. Eine Zielgruppe
 * unter 14 gibt es im Schema nicht; ein Wert außerhalb der Liste scheitert schon an zod. Zusätzlich prüft `preppedAktionV2` den Body
 * noch einmal gegen den Vertrag, und Prepped muss es auf seiner Seite durchsetzen (docs/PREPPED-SCHNITTSTELLE.md).
 */
export async function umfrageAnlegen(z: Zugriff, roh: unknown): Promise<{ hinweis: string }> {
  const p = umfrageFormEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const e = p.data;
  pruefe(z, "umfragen", "schreiben");
  const geprueft = umfragePruefen({
    name: e.name, fragen: e.fragen, ausloeser: e.ausloeser, zielgruppe: e.zielgruppe, anteilMax: Math.round(e.anteilProzent) / 100, laufzeitTage: e.laufzeitTage, status: e.status,
    ...UMFRAGE_REGELN,
  });
  if (!geprueft.ok) throw new Eingabefehler(geprueft.fehler);
  keinPrepped();
  const r = await preppedAktionV2("umfrage-anlegen", geprueft.umfrage, wer(z));
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, "Umfrage anlegen fehlgeschlagen", e.name, "umfrage");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat die Umfrage nicht angelegt: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  await protokolliere(z.akteur, e.status === "aktiv" ? "Umfrage gestartet" : "Umfrage als Entwurf angelegt", `${e.name} (${e.zielgruppe}, ab 14, ${e.fragen.length} Fragen)`, "umfrage");
  await speicherLeeren();
  return { hinweis: e.status === "aktiv" ? "Die Umfrage läuft." : "Die Umfrage ist als Entwurf gespeichert." };
}

export async function umfrageStatusSetzen(z: Zugriff, roh: unknown): Promise<{ hinweis: string }> {
  const p = umfrageStatusEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler("Die Eingabe stimmt nicht.");
  pruefe(z, "umfragen", "schreiben");
  keinPrepped();
  const l = await umfragenLesen(wer(z));
  if (l.zustand !== "ok") throw new Eingabefehler("Die Umfragen konnten nicht geladen werden.");
  const u = l.daten.umfragen.find((x) => x.id === p.data.umfrageId);
  if (!u) throw new Eingabefehler("Diese Umfrage gibt es nicht mehr.");
  if (!statusWechselErlaubt(u.status, p.data.status)) throw new Eingabefehler(`Eine Umfrage mit Status „${UMFRAGE_STATUS_NAME[u.status]}“ lässt sich so nicht ändern.`);
  const r = await preppedAktionV2("umfrage-status", p.data, wer(z));
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, "Umfrage-Status ändern fehlgeschlagen", u.name, "umfrage");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat den Status nicht geändert: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  await protokolliere(z.akteur, `Umfrage: ${UMFRAGE_STATUS_NAME[u.status]} → ${UMFRAGE_STATUS_NAME[p.data.status]}`, u.name, "umfrage");
  await speicherLeeren();
  return { hinweis: `„${u.name}“: ${UMFRAGE_STATUS_NAME[p.data.status]}.` };
}

/** „Zu Wunsch machen“: Der Text kommt aus der Ergebnis-Ansicht (Freitext, nur für berechtigte Rollen), anonym ohne Zuordnung */
export async function zuWunschMachen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  const p = umfrageWunschEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return wunschAusUmfrage(z, p.data.text);
}
