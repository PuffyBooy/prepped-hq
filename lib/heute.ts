import { and, desc, eq, gt, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { job, konto, protokoll, rolle } from "@/lib/db/schema";
import { benachrichtigungenLesen } from "@/lib/benachrichtigungen";
import { protokolliere } from "@/lib/protokoll";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";

/**
 * Daten für die Seite „Heute“. Es gibt nur, was nach Etappe 2 existiert (Benachrichtigungen, Job-Alarme, Team);
 * Aufgaben, Termine und Kennzahlen kommen in ihren Etappen (4, 5, 6) und stehen bis dahin als ehrlicher Platzhalter da.
 * Jede Abfrage richtet sich nach den Rechten der Person.
 */

export type BrauchtItem = {
  /** eindeutig: „n:<id>“ für Benachrichtigungen, „j:<id>“ für Job-Alarme */
  id: string;
  tag: "Hinweis" | "Alarm";
  titel: string;
  info: string;
  href: string | null;
  /** Beschriftung des Direkt-Knopfs (docs/SEITEN.md: „Erledigt“, „Gesehen“) */
  aktion: string;
};

const SIEBEN_TAGE = 7 * 24 * 60 * 60 * 1000;

/** „Braucht dich“: ungelesene Benachrichtigungen + (mit Recht „Server“) gescheiterte Hintergrund-Jobs der letzten 7 Tage */
export async function brauchtDich(z: Zugriff, jetzt: Date = new Date()): Promise<BrauchtItem[]> {
  const items: BrauchtItem[] = [];

  const ben = await benachrichtigungenLesen(z.konto.id, 50);
  for (const b of ben.filter((x) => !x.gelesen)) {
    items.push({ id: `n:${b.id}`, tag: "Hinweis", titel: b.text, info: b.art, href: b.link, aktion: "Erledigt" });
  }

  if (darf(z, "server", "lesen")) {
    const seit = new Date(jetzt.getTime() - SIEBEN_TAGE);
    const kaputt = await db().select({ id: job.id, art: job.art, versuche: job.versuche, geaendertAm: job.geaendertAm }).from(job).where(and(eq(job.status, "fehler"), gt(job.geaendertAm, seit))).orderBy(desc(job.geaendertAm)).limit(10);
    for (const j of kaputt) {
      items.push({ id: `j:${j.id}`, tag: "Alarm", titel: `Hintergrund-Job „${j.art}“ ist gescheitert`, info: `nach ${j.versuche} Versuchen`, href: null, aktion: "Gesehen" });
    }
  }
  // Alarme zuerst
  return items.sort((a, b) => Number(b.tag === "Alarm") - Number(a.tag === "Alarm"));
}

/** Job-Alarm als gesehen markieren. Nur mit Recht „Server“ (voll); steht im Protokoll */
export async function alarmGesehen(z: Zugriff, jobId: string): Promise<void> {
  pruefe(z, "server", "schreiben");
  const [j] = await db().update(job).set({ status: "gesehen", geaendertAm: new Date() }).where(and(eq(job.id, jobId), eq(job.status, "fehler"))).returning({ art: job.art });
  if (!j) return;
  await protokolliere(z.akteur, "Job-Alarm als gesehen markiert", j.art, "system");
}

export type Mitglied = { id: string; name: string; farbe: string; rolle: string };

/** Das Team für „Team online“: aktive Konten. Nur mit Recht „Heute“ (Externe sehen keine Team-Liste) */
export async function teamFuerHeute(z: Zugriff, jetzt: Date = new Date()): Promise<Mitglied[]> {
  if (!darf(z, "heute", "lesen")) return [];
  const zeilen = await db()
    .select({ id: konto.id, name: konto.name, farbe: konto.farbe, rolle: rolle.name, bis: konto.bis })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.status, "aktiv"))
    .orderBy(konto.createdAt);
  return zeilen.filter((k) => !k.bis || k.bis.getTime() >= jetzt.getTime()).map((k) => ({ id: k.id, name: k.name, farbe: k.farbe, rolle: k.rolle ?? "ohne Rolle" }));
}

export type VerlaufZeile = { id: string; wer: string; was: string; zeit: string };

/** „Verlauf“: letzte Ereignisse aus dem Protokoll. Nur mit Recht „Team“, weil das Protokoll Aktionen des Teams zeigt */
export async function verlauf(z: Zugriff, grenze = 6): Promise<VerlaufZeile[]> {
  if (!darf(z, "team", "lesen")) return [];
  // Anmeldungen sind Rauschen im Verlauf; die stehen im Protokoll unter Team & Zugänge
  const zeilen = await db().select({ id: protokoll.id, wer: protokoll.werName, was: protokoll.was, ziel: protokoll.ziel, zeit: protokoll.zeit }).from(protokoll).where(ne(protokoll.art, "anmeldung")).orderBy(desc(protokoll.zeit)).limit(grenze);
  return zeilen.map((p) => ({ id: p.id, wer: p.wer, was: p.ziel ? `${p.was}: ${p.ziel}` : p.was, zeit: p.zeit.toISOString() }));
}
