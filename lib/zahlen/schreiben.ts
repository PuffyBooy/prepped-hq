import "server-only";
import { eq } from "drizzle-orm";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { db } from "@/lib/db";
import { zahlenGrenze } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { GRENZE, MAX_BUDGET_EURO, euro } from "@/lib/zahlen-regeln";

/** Grenzen und Aufgaben aus Zahlen. Jede Änderung steht im Protokoll. Recht „Zahlen“ voll (Standard: Owner und Admin). */

async function setzen(z: Zugriff, schluessel: string, wert: number | null): Promise<void> {
  if (wert === null) { await db().delete(zahlenGrenze).where(eq(zahlenGrenze.schluessel, schluessel)); return; }
  await db().insert(zahlenGrenze).values({ schluessel, wert, geaendertVon: z.konto.id }).onConflictDoUpdate({ target: zahlenGrenze.schluessel, set: { wert, geaendertVon: z.konto.id, geaendertAm: new Date() } });
}

export async function budgetSetzen(z: Zugriff, e: { wochenbudget: number; warnschwelle: number }): Promise<void> {
  pruefe(z, "zahlen", "schreiben");
  if (!(e.wochenbudget > 0) || e.wochenbudget > MAX_BUDGET_EURO) throw new Eingabefehler("Das Wochenbudget muss größer als 0 sein.");
  if (e.warnschwelle < 10 || e.warnschwelle > 100) throw new Eingabefehler("Die Warnschwelle liegt zwischen 10 und 100 Prozent.");
  await setzen(z, GRENZE.budget, e.wochenbudget);
  await setzen(z, GRENZE.warn, e.warnschwelle);
  await protokolliere(z.akteur, "KI-Wochenbudget geändert", `${euro(e.wochenbudget)}, Warnung ab ${e.warnschwelle} %`, "prepped");
}

/** `limit` null oder 0 = Tageslimit entfernen */
export async function tageslimitSetzen(z: Zugriff, funktion: string, limit: number | null): Promise<void> {
  pruefe(z, "zahlen", "schreiben");
  if (limit !== null && (limit < 0 || limit > MAX_BUDGET_EURO)) throw new Eingabefehler("Das Tageslimit ist ungültig.");
  await setzen(z, GRENZE.tag(funktion), limit ? limit : null);
  await protokolliere(z.akteur, limit ? "KI-Tageslimit geändert" : "KI-Tageslimit entfernt", `${funktion}${limit ? `: ${euro(limit)}` : ""}`, "prepped");
}

/** „Aufgabe anlegen“ aus einem Sentry-Fehler: braucht „Zahlen“ (lesen) und „Aufgaben“ (voll), kein Externer */
export async function aufgabeAusSentry(z: Zugriff, p: { titel: string; ort: string; anzahl: number; link: string | null }): Promise<{ id: string; nummer: number }> {
  pruefe(z, "zahlen", "lesen");
  const beschreibung = [`Fehler aus Sentry (Top 5, letzte 7 Tage, ${p.anzahl}× aufgetreten).`, p.ort ? `Ort: ${p.ort}` : "", p.link ? `Link: ${p.link}` : ""].filter(Boolean).join("\n");
  const r = await aufgabeAnlegen(z, { titel: `Sentry: ${p.titel}`.slice(0, 160), beschreibung, prio: "hoch" });
  await protokolliere(z.akteur, "Aufgabe aus Sentry-Fehler angelegt", `PRE-${r.nummer}`, "prepped");
  return r;
}
