import "server-only";
import { and, eq } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { konto, preppedAlarm } from "@/lib/db/schema";
import { aktiveInstallation, installationFinden } from "@/lib/integrationen/installationen";
import { datenschutzLesen, kennzahlenLesen, kiKostenLesen, preppedEingerichtet, serverLesen, type Handelnder } from "@/lib/integrationen/prepped";
import { dsgvoAbgleichen } from "@/lib/nutzer/datenschutz";
import { kennzahlenSchema, kiKostenSchema, serverSchema } from "@/lib/prepped-vertrag";
import { darf, zugriffFuerKonto } from "@/lib/rechte";
import { AUSLASTUNG_WARNUNG, budgetAlarme, DS_BALD_TAGE, dsFristStufe } from "@/lib/zahlen-regeln";
import { grenzenLesen } from "@/lib/zahlen/lesen";
import { mitSpeicher } from "@/lib/zahlen/speicher";

/**
 * Worker-Job „prepped-abgleich“ (alle 5 Minuten, für JEDE Installation mit Schlüssel, siehe lib/installationen-abgleich.ts): holt Kennzahlen, KI-Kosten und Server-Status
 * von Prepped in den Zwischenspeicher, gleicht die Datenschutz-Anfragen ab und löst Alarme aus:
 *   - KI-Wochenbudget (Warnschwelle, überschritten) und Tageslimit je Funktion → Owner/Admin (Recht „Zahlen“ voll)
 *   - Server: Installation kritisch oder Auslastung ab 80 % → alle mit Recht „Server“
 *   - Datenschutz-Anfrage: 7 Tage vor Fristende und bei Überfälligkeit → alle mit Recht „Nutzer“ voll
 * Jeder Alarm wird je Zeitraum nur EINMAL gemeldet (Merkzettel `prepped_alarm`, eindeutiger Index), auch bei zwei Workern.
 */

const SYSTEM_AKTEUR: Handelnder = { id: "hq-worker", rolle: "System" };

export async function kontenMitRecht(bereich: string, aktion: "lesen" | "schreiben", jetzt: Date = new Date()): Promise<string[]> {
  const zeilen = await db().select({ id: konto.id, bis: konto.bis }).from(konto).where(eq(konto.status, "aktiv"));
  const ids: string[] = [];
  for (const k of zeilen) {
    if (k.bis && k.bis.getTime() < jetzt.getTime()) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt, { ohneErklaerung: true });
    if (zg && zg.konto.rolleSchluessel !== "extern" && darf(zg, bereich, aktion)) ids.push(k.id);
  }
  return ids;
}

/** Meldet einmal je (Schlüssel, Zeitraum). Gibt zurück, ob gemeldet wurde. */
export async function einmalMelden(schluessel: string, zeitraum: string, empfaenger: string[], text: string, link: string | null): Promise<boolean> {
  // Je Installation getrennt gemerkt; bei einer anderen Installation als prepped.at nennt der Text sie (Etappe 15)
  const installation = aktiveInstallation();
  if (installation !== "prepped") text = `${installationFinden(installation)?.name ?? installation}: ${text}`;
  const neu = await db().insert(preppedAlarm).values({ installation, schluessel, zeitraum }).onConflictDoNothing().returning({ id: preppedAlarm.id });
  if (neu.length === 0) return false;
  try {
    for (const id of empfaenger) await benachrichtige(id, { art: "alarm", text, link });
  } catch (fehler) {
    // nicht als gemeldet merken, der nächste Lauf versucht es erneut
    await db().delete(preppedAlarm).where(and(eq(preppedAlarm.installation, installation), eq(preppedAlarm.schluessel, schluessel), eq(preppedAlarm.zeitraum, zeitraum)));
    throw fehler;
  }
  return true;
}

export async function preppedAbgleichen(jetzt: Date = new Date()): Promise<{ aktualisiert: number; alarme: number }> {
  if (!preppedEingerichtet()) return { aktualisiert: 0, alarme: 0 };
  let aktualisiert = 0;
  let alarme = 0;
  const erzwingen = { erzwingen: true, jetzt } as const;

  const [k, ki, server] = await Promise.all([
    mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30, SYSTEM_AKTEUR), erzwingen),
    mitSpeicher("ki-kosten", kiKostenSchema, () => kiKostenLesen(SYSTEM_AKTEUR), erzwingen),
    mitSpeicher("server", serverSchema, () => serverLesen(SYSTEM_AKTEUR), erzwingen),
  ]);
  for (const q of [k, ki, server]) if (q.zustand === "ok") aktualisiert++;

  if (ki.zustand === "ok") {
    const g = await grenzenLesen();
    const namen = Object.fromEntries(ki.daten.funktionen.map((f) => [f.schluessel, f.name]));
    const liste = budgetAlarme({ wocheSumme: ki.daten.woche.summe, heute: ki.daten.heute, budget: g.wochenbudget, warnschwelle: g.warnschwelle, limits: g.tageslimits, namen }, jetzt);
    if (liste.length > 0) {
      const empf = await kontenMitRecht("zahlen", "schreiben", jetzt);
      for (const a of liste) if (await einmalMelden(a.schluessel, a.zeitraum, empf, a.text, "/zahlen?tab=ki")) alarme++;
    }
  }

  if (server.zustand === "ok") {
    const tag = wienerTag(jetzt);
    const probleme: { schluessel: string; text: string }[] = [];
    for (const i of server.daten.installationen) if (i.status === "kritisch") probleme.push({ schluessel: `server:${i.schluessel}`, text: `${i.name} ist gestört.` });
    for (const [name, m] of Object.entries(server.daten.auslastung ?? {})) if (m.prozent >= AUSLASTUNG_WARNUNG) probleme.push({ schluessel: `server-last:${name}`, text: `Server-Auslastung hoch: ${name.toUpperCase()} bei ${Math.round(m.prozent)} %.` });
    if (probleme.length > 0) {
      const empf = await kontenMitRecht("server", "lesen", jetzt);
      for (const p of probleme) if (await einmalMelden(p.schluessel, tag, empf, p.text, "/server")) alarme++;
    }
  }

  const ds = await datenschutzLesen(SYSTEM_AKTEUR);
  if (ds.zustand === "ok") {
    const zeilen = await dsgvoAbgleichen(ds.daten, jetzt);
    const heute = wienerTag(jetzt);
    const empf = await kontenMitRecht("nutzer", "schreiben", jetzt);
    for (const z of zeilen) {
      const s = dsFristStufe(z.fristAm, z.status === "erledigt", heute);
      if (s.stufe === "bald" && s.tage <= DS_BALD_TAGE && await einmalMelden(`dsgvo-bald:${z.id}`, z.fristAm, empf, `Datenschutz-Anfrage (${z.art}) läuft in ${s.tage} Tagen ab (${z.fristAm}).`, "/nutzer?tab=datenschutz")) alarme++;
      if (s.stufe === "ueberfaellig" && await einmalMelden(`dsgvo-ueber:${z.id}`, z.fristAm, empf, `Datenschutz-Anfrage (${z.art}) ist überfällig seit ${z.fristAm}.`, "/nutzer?tab=datenschutz")) alarme++;
    }
  }
  return { aktualisiert, alarme };
}

