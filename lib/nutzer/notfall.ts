import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { notfallEinsicht } from "@/lib/db/schema";
import { aktiveInstallation, mitInstallation } from "@/lib/integrationen/installationen";
import { kontoLesen, preppedAktion, preppedEingerichtet, type Handelnder } from "@/lib/integrationen/prepped";
import { einsichtBeendenEingabe, einsichtStartenEingabe } from "@/lib/nutzer-schemas";
import { protokolliere } from "@/lib/protokoll";
import { nurOwner, pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { uhrzeit } from "@/lib/datum";

/**
 * Notfall-Einsicht (CLAUDE.md, „Datenschutz und Sicherheit“): die EINZIGE Ausnahme von „Lernseiten, Tutor-Chats und Uploads sind im
 * HQ nie sichtbar“. Nur der Owner, mit Pflicht-Grund, zeitlich begrenzt (5 bis 120 Minuten), jede Einsicht im HQ-Protokoll UND im
 * Prepped-Protokoll (Prepped bekommt Grund und Akteur mit der Aktion „notfall-einsicht-start“).
 * Das HQ zeigt auch dann KEINE Inhalte: Prepped öffnet die Einsicht in seinem eigenen Admin, das HQ merkt sich nur den Verweis
 * (`adminPfad`) und die Zeit. Nach Ablauf (`bis`) oder „Einsicht jetzt beenden“ gibt es den Verweis nicht mehr.
 */

export async function einsichtStarten(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ id: string }> {
  const p = einsichtStartenEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const e = p.data;
  nurOwner(z);
  pruefe(z, "nutzer", "schreiben");
  if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Die Einsicht wurde nicht geöffnet.");

  const wer: Handelnder = { id: z.konto.id, rolle: z.konto.rolleName };
  const konto = await kontoLesen(e.kontoId, wer);
  if (konto.zustand !== "ok") throw new Eingabefehler("Das Konto konnte nicht geladen werden.");
  const nummer = konto.daten.nummer;

  const [laeuft] = await db().select({ id: notfallEinsicht.id }).from(notfallEinsicht)
    .where(and(eq(notfallEinsicht.installation, aktiveInstallation()), eq(notfallEinsicht.preppedKontoRef, e.kontoId), isNull(notfallEinsicht.beendetAm), gt(notfallEinsicht.bis, jetzt)));
  if (laeuft) throw new Eingabefehler("Für dieses Konto läuft schon eine Einsicht.");

  const r = await preppedAktion("notfall-einsicht-start", { kontoId: e.kontoId, grund: e.grund, dauerMin: e.dauerMin }, wer);
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, "Notfall-Einsicht nicht geöffnet", `Konto ${nummer}: ${e.grund}`, "prepped");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat die Einsicht nicht geöffnet: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  // Nie länger, als der Owner gewählt hat (auch wenn Prepped etwas anderes meldet)
  const hoechstens = jetzt.getTime() + e.dauerMin * 60_000;
  const bisPrepped = r.daten.bis ? Date.parse(r.daten.bis) : hoechstens;
  const bis = new Date(Math.min(bisPrepped, hoechstens));
  const [neu] = await db().insert(notfallEinsicht).values({
    installation: aktiveInstallation(), preppedKontoRef: e.kontoId, kontoNummer: nummer, grund: e.grund, vonId: z.konto.id, vonName: z.konto.name, gestartetAm: jetzt, bis,
    preppedEinsichtId: r.daten.einsichtId ?? null, adminPfad: r.daten.adminPfad ?? null,
  }).returning({ id: notfallEinsicht.id });
  if (!neu) throw new Error("Einsicht wurde nicht gespeichert.");
  await protokolliere(z.akteur, "Notfall-Einsicht geöffnet", `Konto ${nummer}, bis ${uhrzeit(bis)}: ${e.grund}`, "prepped");
  return { id: neu.id };
}

export async function einsichtBeenden(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<void> {
  const p = einsichtBeendenEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  nurOwner(z);
  pruefe(z, "nutzer", "schreiben");
  const [e] = await db().select().from(notfallEinsicht).where(eq(notfallEinsicht.id, p.data.id));
  if (!e) throw new Eingabefehler("Diese Einsicht gibt es nicht.");
  // Die Einsicht wird in der Installation beendet, in der sie geöffnet wurde (nie in einer anderen)
  return mitInstallation(e.installation, () => einsichtBeendenIn(z, e, jetzt));
}

async function einsichtBeendenIn(z: Zugriff, e: typeof notfallEinsicht.$inferSelect, jetzt: Date): Promise<void> {
  if (e.beendetAm || e.bis.getTime() <= jetzt.getTime()) return; // schon vorbei
  const r = await preppedAktion("notfall-einsicht-ende", { kontoId: e.preppedKontoRef }, { id: z.konto.id, rolle: z.konto.rolleName });
  if (r.zustand !== "ok") {
    // Nicht so tun, als sei die Einsicht zu: Prepped weiß es noch nicht. Sie endet dort spätestens zur eingetragenen Zeit.
    await protokolliere(z.akteur, "Notfall-Einsicht konnte nicht beendet werden", `Konto ${e.kontoNummer}`, "prepped");
    throw new Eingabefehler(`Prepped konnte nicht erreicht werden. Die Einsicht endet spätestens um ${uhrzeit(e.bis)}.`);
  }
  await db().update(notfallEinsicht).set({ beendetAm: jetzt }).where(eq(notfallEinsicht.id, e.id));
  await protokolliere(z.akteur, "Notfall-Einsicht beendet", `Konto ${e.kontoNummer}`, "prepped");
}
