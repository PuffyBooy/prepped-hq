import { tageDazu } from "@/lib/aufgaben-regeln";
import { tageBis } from "@/lib/fristen-regeln";
import { wienerTag } from "@/lib/datum";

/**
 * Reine Regeln für Zahlen, Server & Status und Prepped-Nutzer (Etappe 6). Ohne Datenbank und ohne Netz, darum gut testbar.
 * Alles, was Alarme, Fristen und Rechte-Entscheidungen betrifft, steht hier an EINER Stelle.
 */

// ---------- Anzeige ----------

const de = (n: number, nachkomma: number) => n.toLocaleString("de-AT", { minimumFractionDigits: nachkomma, maximumFractionDigits: nachkomma });
export const euro = (n: number): string => `${de(n, 2)} €`;
export const zahlText = (n: number): string => de(n, 0);
export const prozentText = (anteil: number, nachkomma = 0): string => `${de(anteil * 100, nachkomma)} %`;
/** +31 % / −8 % */
export const trendText = (t: number | null): string => (t === null ? "–" : `${t >= 0 ? "+" : "−"}${de(Math.abs(t) * 100, 0)} %`);

// ---------- KI-Budget und Tagesgrenzen (Alarm) ----------

export const BUDGET_STANDARD = { wochenbudget: 60, warnschwelle: 80 } as const;
export const GRENZE = { budget: "ki_wochenbudget", warn: "ki_warnschwelle", tag: (funktion: string) => `ki_tageslimit:${funktion}` } as const;
export const MAX_BUDGET_EURO = 100_000;

export type BudgetStufe = "ok" | "warnung" | "ueberschritten";
export type BudgetStand = { anteil: number; stufe: BudgetStufe };

/** Wie viel vom Wochenbudget ist verbraucht, und ab wann wird gewarnt (Schwelle in Prozent, 10 bis 100)? */
export function budgetStand(summe: number, budget: number, warnschwellePct: number): BudgetStand {
  if (!(budget > 0)) return { anteil: 0, stufe: "ok" };
  const anteil = summe / budget;
  return { anteil, stufe: anteil >= 1 ? "ueberschritten" : anteil * 100 >= warnschwellePct ? "warnung" : "ok" };
}

/** Funktionen, deren Kosten HEUTE das Tageslimit erreicht oder überschritten haben (Limit 0 oder fehlend = kein Limit) */
export function tageslimitAlarme(heute: Record<string, number>, limits: Record<string, number>): { funktion: string; kosten: number; limit: number }[] {
  const r: { funktion: string; kosten: number; limit: number }[] = [];
  for (const [funktion, kosten] of Object.entries(heute)) {
    const limit = limits[funktion];
    if (limit && limit > 0 && kosten >= limit) r.push({ funktion, kosten, limit });
  }
  return r.sort((a, b) => b.kosten / b.limit - a.kosten / a.limit);
}

export type BudgetAlarm = { schluessel: string; zeitraum: string; text: string };

/** Alle Alarme, die jetzt gelten. `schluessel` + `zeitraum` sind der Merkzettel, damit niemand doppelt benachrichtigt wird. */
export function budgetAlarme(
  eingabe: { wocheSumme: number; heute: Record<string, number>; budget: number; warnschwelle: number; limits: Record<string, number>; namen?: Record<string, string> },
  jetzt: Date = new Date(),
): BudgetAlarm[] {
  const tag = wienerTag(jetzt);
  const alarme: BudgetAlarm[] = [];
  const st = budgetStand(eingabe.wocheSumme, eingabe.budget, eingabe.warnschwelle);
  if (st.stufe === "ueberschritten") alarme.push({ schluessel: "ki-woche-ueber", zeitraum: tag, text: `KI-Wochenbudget überschritten: ${euro(eingabe.wocheSumme)} von ${euro(eingabe.budget)}.` });
  else if (st.stufe === "warnung") alarme.push({ schluessel: "ki-woche-warnung", zeitraum: tag, text: `KI-Wochenbudget zu ${Math.round(st.anteil * 100)} % verbraucht (${euro(eingabe.wocheSumme)} von ${euro(eingabe.budget)}).` });
  for (const a of tageslimitAlarme(eingabe.heute, eingabe.limits)) {
    alarme.push({ schluessel: `ki-tag:${a.funktion}`, zeitraum: tag, text: `Tageslimit erreicht: ${eingabe.namen?.[a.funktion] ?? a.funktion} ${euro(a.kosten)} (Limit ${euro(a.limit)}).` });
  }
  return alarme;
}

// ---------- Datenschutz-Anfragen: 30 Tage ab Eingang ----------

export const DS_FRIST_TAGE = 30;
export const DS_BALD_TAGE = 7;

/** Frist = Wiener Tag des Eingangs + 30 Tage */
export const dsFristAm = (eingang: Date | string): string => tageDazu(wienerTag(eingang), DS_FRIST_TAGE);

export type DsFristStufe = "erledigt" | "ueberfaellig" | "bald" | "ok";
export function dsFristStufe(fristAm: string, erledigt: boolean, heute: string): { stufe: DsFristStufe; tage: number } {
  const tage = tageBis(heute, fristAm);
  if (erledigt) return { stufe: "erledigt", tage };
  return { stufe: tage < 0 ? "ueberfaellig" : tage <= DS_BALD_TAGE ? "bald" : "ok", tage };
}
export const dsFristText = (stufe: DsFristStufe, tage: number): string =>
  stufe === "erledigt" ? "erledigt" : tage < 0 ? `${-tage} ${-tage === 1 ? "Tag" : "Tage"} überfällig` : tage === 0 ? "heute fällig" : tage === 1 ? "morgen fällig" : `in ${tage} Tagen fällig`;

// ---------- Rechte für Konto-Aktionen ----------

export const KONTO_AKTIONEN = ["passwort-link", "sperren", "entsperren", "tutor-limit"] as const;
export type KontoAktion = (typeof KONTO_AKTIONEN)[number];
export const KONTO_AKTION_NAME: Record<KontoAktion, string> = { "passwort-link": "Passwort-Link schicken", sperren: "Konto sperren", entsperren: "Konto entsperren", "tutor-limit": "Tutor-Limit ändern" };

/** Support (und Admin) dürfen den Passwort-Link schicken; sperren, entsperren und das Tutor-Limit nur der Owner (docs/SEITEN.md). */
export function kontoAktionErlaubt(aktion: KontoAktion, istOwner: boolean, darfSchreiben: boolean): boolean {
  if (!darfSchreiben) return false;
  return aktion === "passwort-link" ? true : istOwner;
}

// ---------- Notfall-Einsicht ----------

export const NOTFALL_GRUND_MIN = 10;
export const NOTFALL_STANDARD_MIN = 30;
export const NOTFALL_MAX_MIN = 120;

export const einsichtAktiv = (e: { bis: Date; beendetAm: Date | null }, jetzt: Date = new Date()): boolean => e.beendetAm === null && e.bis.getTime() > jetzt.getTime();

// ---------- Server & Status ----------

/** Auslastung ab 80 % ist eine Warnung (docs/SEITEN.md) */
export const AUSLASTUNG_WARNUNG = 80;
export const AUSLASTUNG_KRITISCH = 95;
