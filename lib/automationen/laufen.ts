import "server-only";
import { and, count, eq, like } from "drizzle-orm";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { meineAufgabenHeute } from "@/lib/aufgaben/heute";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { einstellung, kiAktion, postfachGespraech } from "@/lib/db/schema";
import { meineFristenHeute } from "@/lib/fristen/heute";
import { sentryTop5 } from "@/lib/integrationen/sentry";
import { termineHeute } from "@/lib/kalender/lesen";
import { sichtbareAdressIds, sichtbarBedingung } from "@/lib/postfach/zugriff";
import { kiKostenSchema } from "@/lib/prepped-vertrag";
import { darf, KeinZugriffFehler, zugriffFuerKonto } from "@/lib/rechte";
import { grenzenLesen, sentryProblemSchema } from "@/lib/zahlen/lesen";
import { mitSpeicher, speicherLesen } from "@/lib/zahlen/speicher";
import { alteMerkerRaeumen, merkeEinmal, merkerLoeschen } from "./merker";
import {
  briefingFaellig, briefingLeer, briefingSchluessel, briefingText, budgetSchluessel, budgetWarnung, darfAutomation, kontoAusZeitSchluessel,
  sentryAufgabe, sentryNeueProbleme, sentrySchluessel, wochenSchluessel, zeitEinstellungAusWert, ZEIT_SCHLUESSEL_VORSATZ,
  type Automation, type BriefingDaten,
} from "./regeln";

/**
 * Worker-Job „automationen“ (alle 5 Minuten). Drei zeitgesteuerte Automationen, alle regelbasiert (keine KI) und idempotent über
 * Merkzettel in `einstellung` (lib/automationen/merker.ts). Nichts geht nach außen: Es entstehen nur Benachrichtigungen im HQ
 * und, bei Sentry, eine Aufgabe. Jede Person schaltet sie selbst ein (Standard aus).
 */

/** Konten, die diese Automation eingeschaltet haben */
async function eingeschaltet(automation: Automation): Promise<string[]> {
  const zeilen = await db().select({ s: einstellung.schluessel, w: einstellung.wertJson }).from(einstellung).where(like(einstellung.schluessel, `${ZEIT_SCHLUESSEL_VORSATZ}%`));
  const ids: string[] = [];
  for (const z of zeilen) {
    const id = kontoAusZeitSchluessel(z.s);
    if (id && zeitEinstellungAusWert(z.w)[automation]) ids.push(id);
  }
  return ids;
}

// ---------- Morgenbriefing ----------

async function briefingDaten(kontoId: string, jetzt: Date): Promise<BriefingDaten | null> {
  const z = await zugriffFuerKonto(kontoId, jetzt);
  if (!z) return null;
  // Alles über die vorhandenen Lese-Funktionen: Rechte, Sichtbarkeit und Zuständigkeit gelten wie auf der Seite „Heute“
  const [aufgaben, termine, fristen] = await Promise.all([meineAufgabenHeute(z, jetzt, 3), termineHeute(z, jetzt), meineFristenHeute(z, jetzt, 1)]);
  const [entwuerfe] = await db().select({ n: count() }).from(kiAktion).where(and(eq(kiAktion.status, "offen"), eq(kiAktion.art, "entwurf"), eq(kiAktion.kontoId, kontoId)));
  let mails = 0;
  if (darf(z, "postfach", "lesen")) {
    const ids = await sichtbareAdressIds(z);
    const [m] = await db().select({ n: count() }).from(postfachGespraech).where(and(eq(postfachGespraech.status, "offen"), sichtbarBedingung(ids)));
    mails = m?.n ?? 0;
  }
  return {
    aufgaben: { gesamt: aufgaben.gesamt, ueberfaellig: aufgaben.ueberfaellig, titel: aufgaben.aufgaben.slice(0, 3).map((a) => a.titel) },
    // Google-Termine anderer sieht man nur als „Beschäftigt“: zählen ja, Titel nein
    termine: { gesamt: termine.termine.length, eintraege: termine.termine.filter((t) => !t.beschaeftigt).slice(0, 2).map((t) => `${t.ganztag ? "ganztägig" : t.zeit.split("–")[0]} ${t.titel}`) },
    fristen: { gesamt: fristen.gesamt, ueberfaellig: fristen.ueberfaellig },
    entwuerfe: entwuerfe?.n ?? 0,
    mails,
  };
}

/** Werktags ab 7:30 Wiener Zeit eine Benachrichtigung „Dein Tag“ je Person, die es eingeschaltet hat. Gibt die Zahl der Briefings zurück. */
export async function morgenbriefingSenden(jetzt: Date = new Date()): Promise<number> {
  if (!briefingFaellig(jetzt)) return 0;
  const tag = wienerTag(jetzt);
  let gesendet = 0;
  for (const kontoId of await eingeschaltet("morgenbriefing")) {
    const merker = briefingSchluessel(kontoId, tag);
    if (!(await merkeEinmal(merker))) continue; // heute schon erledigt (oder ein anderer Lauf war schneller)
    try {
      const daten = await briefingDaten(kontoId, jetzt);
      if (!daten || briefingLeer(daten)) continue; // gesperrte Konten und leere Tage: nichts schicken, der Merker bleibt
      await benachrichtige(kontoId, { art: "briefing", text: briefingText(daten), link: "/" });
      gesendet++;
    } catch (fehler) {
      await merkerLoeschen(merker);
      throw fehler;
    }
  }
  return gesendet;
}

// ---------- Sentry → Aufgabe ----------

/** Neues Sentry-Problem mit genug Vorkommen → eine Aufgabe „Fehler: …“, nie doppelt. Ohne Sentry-Anbindung still übersprungen. */
export async function sentryZuAufgaben(jetzt: Date = new Date()): Promise<number> {
  const ids = await eingeschaltet("sentry_aufgabe");
  if (ids.length === 0) return 0;
  const antwort = await mitSpeicher("sentry", sentryProblemSchema, () => sentryTop5());
  if (antwort.zustand !== "ok") return 0; // Sentry gerade nicht erreichbar: beim nächsten Lauf wieder

  const bekanntZeilen = await db().select({ s: einstellung.schluessel }).from(einstellung).where(like(einstellung.schluessel, "auto_sentry:%"));
  const bekannt = new Set(bekanntZeilen.map((b) => b.s.slice("auto_sentry:".length)));
  const neue = sentryNeueProbleme(antwort.daten, bekannt);
  if (neue.length === 0) return 0;

  // Wer bekommt die Aufgabe? Zuerst Owner, dann Admin (nur, wer es eingeschaltet hat und Aufgaben anlegen darf)
  const personen = (await Promise.all(ids.map((id) => zugriffFuerKonto(id, jetzt)))).filter((z) => z !== null && darfAutomation(z.konto.rolleSchluessel, "sentry_aufgabe"));
  personen.sort((a, b) => Number(b!.istOwner) - Number(a!.istOwner) || a!.konto.name.localeCompare(b!.konto.name, "de"));

  let angelegt = 0;
  for (const p of neue) {
    const merker = sentrySchluessel(p.id);
    if (!(await merkeEinmal(merker))) continue;
    const a = sentryAufgabe(p);
    let fertig = false;
    for (const z of personen) {
      if (!z) continue;
      try {
        await aufgabeAnlegen(z, { titel: a.titel, beschreibung: a.beschreibung, prio: a.prio, zustaendigId: z.konto.id });
        fertig = true;
        break;
      } catch (fehler) {
        if (fehler instanceof KeinZugriffFehler) continue; // diese Person darf keine Aufgaben anlegen: die nächste probieren
        await merkerLoeschen(merker);
        throw fehler;
      }
    }
    if (fertig) angelegt++;
    else await merkerLoeschen(merker); // niemand darf: später noch einmal versuchen (z. B. nach einer Rechte-Änderung)
  }
  return angelegt;
}

// ---------- Budget-Warnung ----------

/** KI-Wochenkosten (aus dem Zwischenspeicher, den „prepped-abgleich“ füllt) gegen die Warnschwelle. Je Person, Woche und Stufe einmal. */
export async function budgetWarnen(jetzt: Date = new Date()): Promise<number> {
  const ids = await eingeschaltet("budget_warnung");
  if (ids.length === 0) return 0;
  const gespeichert = await speicherLesen("ki-kosten", kiKostenSchema);
  if (!gespeichert || gespeichert.beispiel) return 0; // keine echten Zahlen: nichts warnen
  const g = await grenzenLesen();
  const w = budgetWarnung(gespeichert.daten.woche.summe, g.wochenbudget, g.warnschwelle);
  if (!w) return 0;
  const woche = wochenSchluessel(jetzt);
  let gesendet = 0;
  for (const kontoId of ids) {
    const z = await zugriffFuerKonto(kontoId, jetzt);
    if (!z || !darfAutomation(z.konto.rolleSchluessel, "budget_warnung") || !darf(z, "zahlen", "lesen")) continue;
    const merker = budgetSchluessel(kontoId, woche, w.stufe);
    if (!(await merkeEinmal(merker))) continue;
    try {
      await benachrichtige(kontoId, { art: "alarm", text: w.text, link: "/zahlen?tab=ki" });
      gesendet++;
    } catch (fehler) {
      await merkerLoeschen(merker);
      throw fehler;
    }
  }
  return gesendet;
}

/** Der Worker-Job: alle drei, einzeln abgesichert (eine kaputte Quelle stoppt die anderen nicht), danach alte Merker wegräumen */
export async function automationenLaufen(jetzt: Date = new Date()): Promise<{ briefings: number; aufgaben: number; warnungen: number }> {
  const fehler: unknown[] = [];
  const versuche = async (f: () => Promise<number>): Promise<number> => {
    try { return await f(); } catch (e) { fehler.push(e); return 0; }
  };
  const ergebnis = {
    briefings: await versuche(() => morgenbriefingSenden(jetzt)),
    aufgaben: await versuche(() => sentryZuAufgaben(jetzt)),
    warnungen: await versuche(() => budgetWarnen(jetzt)),
  };
  await versuche(() => alteMerkerRaeumen(jetzt));
  if (fehler.length > 0) throw fehler[0];
  return ergebnis;
}

