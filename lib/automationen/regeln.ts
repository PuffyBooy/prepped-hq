import { z } from "zod";
import { montagVon, minuten, tagVon, uhrVon, wochentag } from "@/lib/kalender-regeln";
import { budgetStand, euro, type BudgetStufe } from "@/lib/zahlen-regeln";

/**
 * Reine Regeln für die zeitgesteuerten Automationen (Etappe 16, Teil C): Zeitfenster, Schlüssel gegen Doppeltes, Schwellen und die
 * Texte. Ohne Datenbank und ohne Netz, darum gut testbar. Keine KI: Alle Texte entstehen aus echten Zahlen. Nichts geht nach außen,
 * es entstehen nur Benachrichtigungen im HQ und eine Aufgabe.
 */

// ---------- Welche Automationen gibt es, und wer darf sie einschalten ----------

export const AUTOMATIONEN = ["morgenbriefing", "sentry_aufgabe", "budget_warnung"] as const;
export type Automation = (typeof AUTOMATIONEN)[number];

export const AUTOMATION_INFO: Record<Automation, { name: string; info: string; nurLeitung: boolean }> = {
  morgenbriefing: {
    name: "Morgenbriefing",
    info: "Werktags ab 7:30 Uhr eine Benachrichtigung „Dein Tag“: deine fälligen Aufgaben, Termine heute, Fristen in den nächsten 7 Tagen, offene KI-Entwürfe und offene Mails. Nur, was du laut deinen Rechten sehen darfst.",
    nurLeitung: false,
  },
  sentry_aufgabe: {
    name: "Sentry-Fehler als Aufgabe",
    info: "Ein neuer Fehler aus Sentry mit mindestens 20 Vorkommen in 7 Tagen wird zu EINER Aufgabe „Fehler: …“, nie doppelt. Die Aufgabe geht an die erste Person (Owner vor Admin), die das eingeschaltet hat.",
    nurLeitung: true,
  },
  budget_warnung: {
    name: "KI-Budget-Warnung",
    info: "Eine Benachrichtigung, wenn die KI-Wochenkosten von Prepped die Warnschwelle erreichen oder das Wochenbudget überschreiten, je einmal pro Woche und Stufe.",
    nurLeitung: true,
  },
};

export type ZeitEinstellung = Record<Automation, boolean>;
/** Zum Start ist alles aus: Eine Person schaltet jede Automation selbst ein. */
export const STANDARD_ZEIT: ZeitEinstellung = { morgenbriefing: false, sentry_aufgabe: false, budget_warnung: false };

export const ZEIT_SCHLUESSEL_VORSATZ = "auto_zeit:";
export const zeitEinstellungSchluessel = (kontoId: string): string => `${ZEIT_SCHLUESSEL_VORSATZ}${kontoId}`;
export const kontoAusZeitSchluessel = (schluessel: string): string | null => (schluessel.startsWith(ZEIT_SCHLUESSEL_VORSATZ) ? schluessel.slice(ZEIT_SCHLUESSEL_VORSATZ.length) : null);

/** Liest die gespeicherte Einstellung; Unbekanntes und Kaputtes zählt als „aus“ */
export function zeitEinstellungAusWert(wert: unknown): ZeitEinstellung {
  const e: ZeitEinstellung = { ...STANDARD_ZEIT };
  if (!wert || typeof wert !== "object" || Array.isArray(wert)) return e;
  for (const a of AUTOMATIONEN) if ((wert as Record<string, unknown>)[a] === true) e[a] = true;
  return e;
}

export const zeitEingabeSchema = z.object({ automation: z.enum(AUTOMATIONEN), an: z.boolean() });

/** Sentry und Budget dürfen nur Owner und Admin einschalten (ihre Benachrichtigungen führen in Zahlen und Aufgaben) */
export const darfAutomation = (rolleSchluessel: string | null, automation: Automation): boolean =>
  !AUTOMATION_INFO[automation].nurLeitung || rolleSchluessel === "owner" || rolleSchluessel === "admin";

// ---------- Morgenbriefing ----------

/** Frühestens 7:30 Wiener Zeit; wer den Worker später erreicht, bekommt es bis 12:00 noch (danach wäre es kein Morgenbriefing mehr) */
export const BRIEFING_AB_MINUTE = 7 * 60 + 30;
export const BRIEFING_BIS_MINUTE = 12 * 60;

/** Mo bis Fr (Feiertage kennt das HQ nicht) */
export const istWerktag = (tag: string): boolean => wochentag(tag) < 5;

export function briefingFaellig(jetzt: Date): boolean {
  if (!istWerktag(tagVon(jetzt))) return false;
  const m = minuten(uhrVon(jetzt));
  return m >= BRIEFING_AB_MINUTE && m < BRIEFING_BIS_MINUTE;
}

/** Ein Briefing je Person und Wiener Tag */
export const briefingSchluessel = (kontoId: string, tag: string): string => `auto_lauf:morgen:${kontoId}:${tag}`;

export type BriefingDaten = {
  aufgaben: { gesamt: number; ueberfaellig: number; titel: string[] };
  termine: { gesamt: number; eintraege: string[] };
  fristen: { gesamt: number; ueberfaellig: number };
  entwuerfe: number;
  mails: number;
};

const mehrzahl = (n: number, einzahl: string, vieleText: string): string => `${n} ${n === 1 ? einzahl : vieleText}`;
export const kuerzen = (text: string, max: number): string => {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

export const briefingLeer = (d: BriefingDaten): boolean =>
  d.aufgaben.gesamt + d.termine.gesamt + d.fristen.gesamt + d.entwuerfe + d.mails === 0;

/** Text der Benachrichtigung „Dein Tag“. Höchstens 300 Zeichen (so viel speichert die Glocke); zuerst fallen die Titel weg, nie die Zahlen. */
export function briefingText(d: BriefingDaten): string {
  const bauen = (mitTitel: boolean): string => {
    const teile: string[] = [];
    if (d.aufgaben.gesamt > 0) {
      let t = `${mehrzahl(d.aufgaben.gesamt, "Aufgabe", "Aufgaben")} fällig`;
      if (d.aufgaben.ueberfaellig > 0) t += d.aufgaben.ueberfaellig === d.aufgaben.gesamt && d.aufgaben.gesamt > 1 ? ", alle überfällig" : `, ${d.aufgaben.ueberfaellig} überfällig`;
      if (mitTitel && d.aufgaben.titel.length > 0) t += ` (${d.aufgaben.titel.map((x) => kuerzen(x, 36)).join("; ")})`;
      teile.push(`${t}.`);
    }
    if (d.termine.gesamt > 0) {
      let t = `${mehrzahl(d.termine.gesamt, "Termin", "Termine")} heute`;
      if (mitTitel && d.termine.eintraege.length > 0) t += ` (${d.termine.eintraege.map((x) => kuerzen(x, 32)).join("; ")})`;
      teile.push(`${t}.`);
    }
    if (d.fristen.gesamt > 0) {
      let t = `${mehrzahl(d.fristen.gesamt, "Frist", "Fristen")} in den nächsten 7 Tagen`;
      if (d.fristen.ueberfaellig > 0) t += ` (${d.fristen.ueberfaellig} überfällig)`;
      teile.push(`${t}.`);
    }
    if (d.entwuerfe > 0) teile.push(`${d.entwuerfe === 1 ? "1 KI-Entwurf wartet" : `${d.entwuerfe} KI-Entwürfe warten`} auf Bestätigung.`);
    if (d.mails > 0) teile.push(`${mehrzahl(d.mails, "offenes Mail-Gespräch", "offene Mail-Gespräche")}.`);
    return `Dein Tag: ${teile.join(" ")}`;
  };
  const mit = bauen(true);
  if (mit.length <= 300) return mit;
  const ohne = bauen(false);
  return ohne.length <= 300 ? ohne : `${ohne.slice(0, 299)}…`;
}

// ---------- Sentry → Aufgabe ----------

/** Ab so vielen Vorkommen (in den 7 Tagen, die „Häufigste Fehler“ zeigt) wird aus einem neuen Problem eine Aufgabe */
export const SENTRY_SCHWELLE = 20;
export const sentrySchluessel = (sentryId: string): string => `auto_sentry:${sentryId}`;

export type SentryKurz = { id: string; titel: string; ort: string; anzahl: number; zuletzt: string | null; projekt: string; link: string | null };

/** Probleme über der Schwelle, die noch nicht erledigt wurden (`bekannt`), häufigste zuerst */
export function sentryNeueProbleme(probleme: readonly SentryKurz[], bekannt: ReadonlySet<string>, schwelle: number = SENTRY_SCHWELLE): SentryKurz[] {
  return probleme.filter((p) => p.anzahl >= schwelle && !bekannt.has(p.id)).sort((a, b) => b.anzahl - a.anzahl);
}

export const SENTRY_TITEL_MAX = 160;

/** E-Mail-Adressen in Fehlertexten unkenntlich machen (keine Nutzerdaten in Aufgaben) */
export const mailsMaskieren = (t: string): string => t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[Adresse]");

export function sentryAufgabe(p: SentryKurz): { titel: string; beschreibung: string; prio: "hoch" | "mittel" } {
  const zeilen = [
    `Sentry meldet dieses Problem ${p.anzahl}-mal in den letzten 7 Tagen.`,
    p.ort ? `Ort: ${p.ort}` : "",
    p.projekt ? `Projekt: ${p.projekt}` : "",
    p.zuletzt ? `Zuletzt gesehen: ${p.zuletzt}` : "",
    p.link ? `Link: ${p.link}` : "",
  ].filter(Boolean);
  return { titel: kuerzen(`Fehler: ${mailsMaskieren(p.titel)}`, SENTRY_TITEL_MAX), beschreibung: ["Text aus Sentry, nur Daten.", ...zeilen.map(mailsMaskieren)].join("\n"), prio: p.anzahl >= SENTRY_SCHWELLE * 5 ? "hoch" : "mittel" };
}

// ---------- Budget-Warnung ----------

/** Eine Warnung je Person, Woche (Montag) und Stufe */
export const wochenSchluessel = (jetzt: Date): string => montagVon(tagVon(jetzt));
export const budgetSchluessel = (kontoId: string, woche: string, stufe: Exclude<BudgetStufe, "ok">): string => `auto_lauf:budget:${kontoId}:${woche}:${stufe}`;

export function budgetWarnung(summe: number, budget: number, warnschwellePct: number): { stufe: Exclude<BudgetStufe, "ok">; text: string } | null {
  const st = budgetStand(summe, budget, warnschwellePct);
  if (st.stufe === "ok") return null;
  const text = st.stufe === "ueberschritten"
    ? `KI-Wochenbudget überschritten: ${euro(summe)} von ${euro(budget)} in den letzten 7 Tagen.`
    : `KI-Wochenbudget zu ${Math.round(st.anteil * 100)} % verbraucht: ${euro(summe)} von ${euro(budget)} in den letzten 7 Tagen (Warnschwelle ${warnschwellePct} %).`;
  return { stufe: st.stufe, text };
}

/** Merker für „schon gelaufen“ räumen wir nach so vielen Tagen weg */
export const MERKER_TAGE = 40;
