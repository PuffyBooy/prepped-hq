import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { job, kiAktion, konto, markeDatei, protokoll, rolle, socialPost } from "@/lib/db/schema";
import { benachrichtigungenLesen } from "@/lib/benachrichtigungen";
import { protokolliere } from "@/lib/protokoll";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { istExtern } from "@/lib/chat/zugriff";
import { wartendePrs } from "@/lib/releases/lesen";

/**
 * Daten für die Seite „Heute“. Es gibt nur, was nach Etappe 2 existiert (Benachrichtigungen, Job-Alarme, Team);
 * Aufgaben, Termine und Kennzahlen kommen in ihren Etappen (4, 5, 6) und stehen bis dahin als ehrlicher Platzhalter da.
 * Jede Abfrage richtet sich nach den Rechten der Person.
 */

export type BrauchtItem = {
  /** eindeutig: „n:<id>“ für Benachrichtigungen, „j:<id>“ für Job-Alarme, „s:<id>“ Social-Freigabe, „m:<id>“ Marken-Datei, „k:<id>“ KI-Entwurf */
  id: string;
  tag: "Hinweis" | "Alarm" | "Freigabe" | "Entwurf";
  titel: string;
  info: string;
  href: string | null;
  /** Beschriftung des Direkt-Knopfs (docs/SEITEN.md: „Erledigt“, „Gesehen“). Ohne Direkt-Aktion (Freigaben, Entwürfe) null: dort entscheidet die Person auf der Seite dahinter */
  aktion: string | null;
};

/** Offene PRs kurz merken (60 Sekunden), damit Heute nicht bei jedem Aufruf GitHub fragt; Fehler machen die Seite nicht kaputt */
let prCache: { bis: number; liste: Awaited<ReturnType<typeof wartendePrs>>["wartend"] } | null = null;
async function prsGemerkt() {
  if (prCache && prCache.bis > Date.now()) return prCache.liste;
  try {
    const { wartend } = await wartendePrs();
    prCache = { bis: Date.now() + 60_000, liste: wartend };
    return wartend;
  } catch {
    return [];
  }
}

const SIEBEN_TAGE = 7 * 24 * 60 * 60 * 1000;

/**
 * „Wartet auf dich“ (Heute): alles an einer Stelle. Ungelesene Benachrichtigungen, (mit Recht „Server“) gescheiterte
 * Hintergrund-Jobs der letzten 7 Tage, Social-Posts und Marken-Dateien, die auf Freigabe warten (nur der Owner gibt frei),
 * und offene KI-Entwürfe (eigene, der Owner sieht alle). Freigaben und Entwürfe haben keinen Direkt-Knopf: sie öffnen die Seite dahinter.
 */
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
  // Freigaben: nur der Owner darf freigeben (lib/social/zugriff.ts), darum sehen nur Owner diese Zeilen
  if (z.istOwner && darf(z, "social", "lesen")) {
    const posts = await db().select({ id: socialPost.id, nummer: socialPost.nummer, titel: socialPost.titel }).from(socialPost).where(eq(socialPost.status, "zur_freigabe")).orderBy(desc(socialPost.geaendertAm)).limit(10);
    for (const p of posts) items.push({ id: `s:${p.id}`, tag: "Freigabe", titel: `Social-Post „${p.titel}“`, info: "wartet auf deine Freigabe", href: "/social", aktion: null });
  }
  if (z.istOwner && darf(z, "marke", "lesen")) {
    const dateien = await db().select({ id: markeDatei.id }).from(markeDatei).where(eq(markeDatei.freigabe, "wartet")).limit(1);
    if (dateien.length > 0) {
      const [n] = await db().select({ n: sql<number>`count(*)::int` }).from(markeDatei).where(eq(markeDatei.freigabe, "wartet"));
      items.push({ id: "m:alle", tag: "Freigabe", titel: `${n?.n ?? 1} Datei${(n?.n ?? 1) === 1 ? "" : "en"} im Marken-Ordner`, info: "warten auf deine Freigabe", href: "/marke", aktion: null });
    }
  }
  // Offene Pull Requests aus GitHub (derselbe Abgleich wie „Wartet auf deine Freigabe“ unter Releases). Nur der Owner, der sie merged.
  if (z.istOwner && darf(z, "releases", "lesen") && !istExtern(z)) {
    for (const p of (await prsGemerkt()).slice(0, 5)) items.push({ id: `p:${p.repo}#${p.nummer}`, tag: "Freigabe", titel: `Pull Request: ${p.titel}`, info: `${p.repo.split("/")[1]} #${p.nummer} · von ${p.autor}`, href: "/releases", aktion: null });
  }
  if (darf(z, "ki", "lesen")) {
    const entwuerfe = await db()
      .select({ id: kiAktion.id, was: kiAktion.was, ziel: kiAktion.ziel })
      .from(kiAktion)
      .where(and(eq(kiAktion.status, "offen"), eq(kiAktion.art, "entwurf"), z.istOwner ? sql`true` : eq(kiAktion.kontoId, z.konto.id)))
      .orderBy(desc(kiAktion.erstelltAm))
      .limit(10);
    for (const e of entwuerfe) items.push({ id: `k:${e.id}`, tag: "Entwurf", titel: e.ziel ? `${e.was}: ${e.ziel}` : e.was, info: "KI-Entwurf wartet auf deine Bestätigung", href: "/ki", aktion: null });
  }
  // Alarme zuerst, dann Freigaben und Entwürfe, dann Hinweise
  const rang = { Alarm: 0, Freigabe: 1, Entwurf: 2, Hinweis: 3 } as const;
  return items.sort((a, b) => rang[a.tag] - rang[b.tag]);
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
