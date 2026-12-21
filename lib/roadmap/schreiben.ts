import "server-only";
import { and, eq } from "drizzle-orm";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { db } from "@/lib/db";
import { aufgabe, roadmapThema, roadmapThemaAufgabe, wunsch } from "@/lib/db/schema";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { preppedAktionV2, preppedEingerichtet, type Handelnder } from "@/lib/integrationen/prepped";
import { themaAufgabeEingabe, themaIdEingabe, themaNeuEingabe, themaStatusEingabe, wunschIdEingabe, wunschNeuEingabe, wunschStatusEingabe, wunschThemaEingabe } from "@/lib/bereiche-schemas";
import { personenMitRecht } from "@/lib/personen";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { istWunschStatus, kannBenachrichtigen, kannLive, WUNSCH_STATUS_NAME } from "@/lib/roadmap-regeln";
import { Eingabefehler } from "@/lib/team/fehler";

/** Roadmap & Wünsche schreiben: Recht „Roadmap“ voll am Server, Eingabe mit zod, Protokoll (Art „roadmap“). */

const wer = (z: Zugriff): Handelnder => ({ id: z.konto.id, rolle: z.konto.rolleName });
const fehlerAus = (p: { error: { issues: { message: string }[] } }) => new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");

async function wunschHolen(id: string) {
  const [w] = await db().select().from(wunsch).where(and(eq(wunsch.id, id), eq(wunsch.installation, aktiveInstallation())));
  if (!w) throw new Eingabefehler("Diesen Wunsch gibt es nicht mehr.");
  return w;
}

const kurz = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}…` : t);

export async function wunschErfassen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  const p = wunschNeuEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const [w] = await db().insert(wunsch).values({ installation: aktiveInstallation(), text: p.data.text, rolle: "team", quelle: p.data.quelle, erfasstVon: z.konto.id }).returning({ id: wunsch.id });
  if (!w) throw new Error("Wunsch wurde nicht gespeichert.");
  await protokolliere(z.akteur, "Wunsch erfasst", kurz(p.data.text), "roadmap");
  return { id: w.id };
}

/** Wunsch aus einer Umfrage (Ergebnis-Seite, „Zu Wunsch machen“): Recht „Umfragen“ voll, nicht „Roadmap“ */
export async function wunschAusUmfrage(z: Zugriff, text: string): Promise<{ id: string }> {
  pruefe(z, "umfragen", "schreiben");
  const p = wunschNeuEingabe.safeParse({ text, quelle: "team" });
  if (!p.success) throw fehlerAus(p);
  const [w] = await db().insert(wunsch).values({ installation: aktiveInstallation(), text: p.data.text, rolle: "unbekannt", quelle: "umfrage", erfasstVon: z.konto.id }).returning({ id: wunsch.id });
  if (!w) throw new Error("Wunsch wurde nicht gespeichert.");
  await protokolliere(z.akteur, "Wunsch aus Umfrage erfasst", kurz(p.data.text), "umfrage");
  return { id: w.id };
}

export async function wunschStatusSetzen(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<void> {
  const p = wunschStatusEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const w = await wunschHolen(p.data.wunschId);
  const von = istWunschStatus(w.status) ? w.status : "neu";
  if (von === p.data.status) return;
  if (p.data.status === "live" && !kannLive(von)) throw new Eingabefehler("Ein abgelehnter Wunsch kann nicht live gehen. Setze ihn zuerst zurück.");
  await db().update(wunsch).set({
    status: p.data.status, begruendung: p.data.status === "abgelehnt" ? p.data.begruendung ?? null : null,
    liveAm: p.data.status === "live" ? jetzt : null, geaendertAm: jetzt,
  }).where(eq(wunsch.id, w.id));
  await protokolliere(z.akteur, `Wunsch: ${WUNSCH_STATUS_NAME[von]} → ${WUNSCH_STATUS_NAME[p.data.status]}`, p.data.begruendung ? `${kurz(w.text)}: ${p.data.begruendung}` : kurz(w.text), "roadmap");
}

export async function wunschZuThema(z: Zugriff, roh: unknown): Promise<void> {
  const p = wunschThemaEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const w = await wunschHolen(p.data.wunschId);
  if (p.data.themaId) {
    const [t] = await db().select({ id: roadmapThema.id }).from(roadmapThema).where(eq(roadmapThema.id, p.data.themaId));
    if (!t) throw new Eingabefehler("Dieses Thema gibt es nicht mehr.");
  }
  await db().update(wunsch).set({ themaId: p.data.themaId, geaendertAm: new Date(), ...(p.data.themaId && w.status === "neu" ? { status: "geplant" } : {}) }).where(eq(wunsch.id, w.id));
  await protokolliere(z.akteur, p.data.themaId ? "Wunsch zu Thema hinzugefügt" : "Wunsch von Thema gelöst", kurz(w.text), "roadmap");
}

export async function aufgabeAusWunsch(z: Zugriff, roh: unknown): Promise<{ id: string; nummer: number }> {
  const p = wunschIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const w = await wunschHolen(p.data.wunschId);
  if (w.aufgabeId) throw new Eingabefehler("Zu diesem Wunsch gibt es schon eine Aufgabe.");
  const neu = await aufgabeAnlegen(z, { titel: `Wunsch: ${kurz(w.text)}`.slice(0, 160), beschreibung: `Nutzerwunsch (${w.stimmen} Stimmen, Quelle ${w.quelle}):\n${w.text}`, zustaendigId: z.konto.id });
  await db().update(aufgabe).set({ quelle: "wunsch", quelleId: w.id }).where(eq(aufgabe.id, neu.id));
  await db().update(wunsch).set({ aufgabeId: neu.id, geaendertAm: new Date(), ...(w.status === "neu" ? { status: "geprueft" } : {}) }).where(eq(wunsch.id, w.id));
  await protokolliere(z.akteur, "Aufgabe aus Wunsch angelegt", `PRE-${neu.nummer}: ${kurz(w.text)}`, "roadmap");
  return neu;
}

/**
 * „Nutzer:innen benachrichtigen“: Prepped zeigt den Konten, die für den Wunsch gestimmt haben, einen Hinweis in der App (Aktion
 * `wunsch-live`). Keine Mail, keine Namen kommen zurück, nur die Zahl. Einmal je Wunsch.
 */
export async function wunschBenachrichtigen(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ hinweis: string }> {
  const p = wunschIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const w = await wunschHolen(p.data.wunschId);
  if (w.liveGemeldetAm) throw new Eingabefehler("Die Nutzer:innen sind zu diesem Wunsch schon benachrichtigt.");
  if (!kannBenachrichtigen(w)) throw new Eingabefehler("Benachrichtigen geht nur bei Wünschen aus Prepped, die live sind und Stimmen haben.");
  if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Es wurde niemand benachrichtigt.");
  const r = await preppedAktionV2("wunsch-live", { wunschId: w.externId, text: `Dein Wunsch ist live: ${kurz(w.text)}`.slice(0, 200) }, wer(z));
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, "Benachrichtigung „Wunsch live“ fehlgeschlagen", kurz(w.text), "roadmap");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat die Benachrichtigung nicht verschickt: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  await db().update(wunsch).set({ liveGemeldetAm: jetzt }).where(eq(wunsch.id, w.id));
  await protokolliere(z.akteur, "Nutzer:innen über Wunsch benachrichtigt", `${kurz(w.text)}${r.daten.empfaenger !== undefined ? ` (${r.daten.empfaenger} Konten)` : ""}`, "roadmap");
  return { hinweis: r.daten.empfaenger !== undefined ? `${r.daten.empfaenger} Konten bekommen den Hinweis in Prepped.` : "Prepped zeigt den Hinweis den Konten, die gestimmt haben." };
}

// ---------- Themen ----------

export async function themaAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  const p = themaNeuEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  if (p.data.zustId && !(await personenMitRecht("roadmap", "schreiben")).some((x) => x.id === p.data.zustId)) throw new Eingabefehler("Diese Person darf die Roadmap nicht bearbeiten.");
  const [t] = await db().insert(roadmapThema).values({ titel: p.data.titel, beschreibung: p.data.beschreibung, zeitraum: p.data.zeitraum, zustId: p.data.zustId ?? null }).returning({ id: roadmapThema.id });
  if (!t) throw new Error("Thema wurde nicht angelegt.");
  await protokolliere(z.akteur, "Roadmap-Thema angelegt", p.data.titel, "roadmap");
  return { id: t.id };
}

export async function themaStatusSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const p = themaStatusEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const [t] = await db().update(roadmapThema).set({ status: p.data.status, geaendertAm: new Date() }).where(eq(roadmapThema.id, p.data.themaId)).returning({ titel: roadmapThema.titel });
  if (!t) throw new Eingabefehler("Dieses Thema gibt es nicht mehr.");
  await protokolliere(z.akteur, "Roadmap-Thema: Status geändert", `${t.titel}: ${p.data.status}`, "roadmap");
}

export async function themaAufgabeVerknuepfen(z: Zugriff, roh: unknown): Promise<{ nummer: number }> {
  const p = themaAufgabeEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  pruefe(z, "aufgaben", "lesen");
  const [a] = await db().select({ id: aufgabe.id, nummer: aufgabe.nummer }).from(aufgabe).where(eq(aufgabe.nummer, p.data.nummer));
  if (!a) throw new Eingabefehler(`PRE-${p.data.nummer} gibt es nicht.`);
  const [t] = await db().select({ titel: roadmapThema.titel }).from(roadmapThema).where(eq(roadmapThema.id, p.data.themaId));
  if (!t) throw new Eingabefehler("Dieses Thema gibt es nicht mehr.");
  await db().insert(roadmapThemaAufgabe).values({ themaId: p.data.themaId, aufgabeId: a.id }).onConflictDoNothing();
  await protokolliere(z.akteur, "Aufgabe mit Roadmap-Thema verknüpft", `${t.titel}: PRE-${a.nummer}`, "roadmap");
  return { nummer: a.nummer };
}

export async function themaLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  const p = themaIdEingabe.safeParse(roh);
  if (!p.success) throw fehlerAus(p);
  pruefe(z, "roadmap", "schreiben");
  const [t] = await db().delete(roadmapThema).where(eq(roadmapThema.id, p.data.themaId)).returning({ titel: roadmapThema.titel });
  if (t) await protokolliere(z.akteur, "Roadmap-Thema gelöscht", t.titel, "roadmap");
}
