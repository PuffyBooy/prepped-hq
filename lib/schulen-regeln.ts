import { tageDazu } from "@/lib/aufgaben-regeln";
import { LIZENZ_HOECHSTENS } from "@/lib/prepped-vertrag";

/** Reine Regeln für das Schul-CRM (Etappe 8, docs/SEITEN.md, Seite „Schulen“). Ohne Datenbank, gut testbar. */

export const SCHUL_STATUS = ["neu", "angefragt", "erstgespraech", "testphase", "partner", "pausiert"] as const;
export type SchulStatus = (typeof SCHUL_STATUS)[number];
export const istSchulStatus = (w: unknown): w is SchulStatus => typeof w === "string" && (SCHUL_STATUS as readonly string[]).includes(w);
export const SCHUL_STATUS_NAME: Record<SchulStatus, string> = { neu: "Neu", angefragt: "Angefragt", erstgespraech: "Erstgespräch", testphase: "Testphase", partner: "Partnerschule", pausiert: "Pausiert" };

export const SCHUL_QUELLEN = ["formular", "mail", "messe", "empfehlung"] as const;
export type SchulQuelle = (typeof SCHUL_QUELLEN)[number];
export const SCHUL_QUELLE_NAME: Record<SchulQuelle, string> = { formular: "Formular", mail: "Mail schulen@", messe: "Messe", empfehlung: "Empfehlung" };

export const SCHULFORMEN_CRM = ["AHS", "HTL", "HAK", "BORG", "andere"] as const;
export const BUNDESLAENDER = ["Wien", "Niederösterreich", "Oberösterreich", "Steiermark", "Kärnten", "Salzburg", "Tirol", "Vorarlberg", "Burgenland"] as const;

export const VERLAUF_ART = ["notiz", "anruf", "mail", "status", "system"] as const;
export type VerlaufArt = (typeof VERLAUF_ART)[number];
export const VERLAUF_ART_NAME: Record<VerlaufArt, string> = { notiz: "Notiz", anruf: "Anruf", mail: "Mail", status: "Status", system: "System" };

/** Neue Schule: startet als „Angefragt“ mit dem Schritt „Erstkontakt beantworten“ bis übermorgen (docs/SEITEN.md) */
export const ERSTER_SCHRITT = "Erstkontakt beantworten";
export const erstKontaktBis = (heute: string): string => tageDazu(heute, 2);
/** Erinnerung für Schul-Schritte: am Tag vorher und am Tag selbst (Fristen-Logik: „Tage vorher“) */
export const SCHRITT_ERINNERN_TAGE = [1, 0] as const;

/** `YYYY-MM-DD` plus Monate, am Monatsende abgeschnitten (31.8. + 6 Monate = 28.2.) */
export function monateDazu(tag: string, monate: number): string {
  const j = Number(tag.slice(0, 4));
  const m = Number(tag.slice(5, 7)) - 1 + monate;
  const t = Number(tag.slice(8, 10));
  const jahr = j + Math.floor(m / 12);
  const monat = ((m % 12) + 12) % 12;
  const letzter = new Date(Date.UTC(jahr, monat + 1, 0)).getUTCDate();
  return `${jahr}-${String(monat + 1).padStart(2, "0")}-${String(Math.min(t, letzter)).padStart(2, "0")}`;
}

export type Verlaengerung = { moeglich: true; neu: string; gekappt: boolean } | { moeglich: false; grund: string };

/**
 * „Zugang verlängern“: +6 Monate ab dem Ende der Lizenz (ist sie schon abgelaufen oder gibt es kein Datum: ab heute), höchstens bis
 * 31.8.2028. Ist das Maximum schon erreicht, geht es nicht.
 */
export function lizenzVerlaengern(lizenzBis: string | null, heute: string): Verlaengerung {
  if (lizenzBis && lizenzBis >= LIZENZ_HOECHSTENS) return { moeglich: false, grund: `Die Lizenz läuft schon bis ${LIZENZ_HOECHSTENS.split("-").reverse().join(".")}, länger geht es nicht.` };
  const basis = lizenzBis && lizenzBis > heute ? lizenzBis : heute;
  const roh = monateDazu(basis, 6);
  const neu = roh > LIZENZ_HOECHSTENS ? LIZENZ_HOECHSTENS : roh;
  return { moeglich: true, neu, gekappt: roh > LIZENZ_HOECHSTENS };
}

export function schulenSatz(offeneAnfragen: number | null, faellig: number, gesamt: number): string {
  const a = offeneAnfragen === null ? "" : offeneAnfragen > 0 ? ` ${offeneAnfragen} neue ${offeneAnfragen === 1 ? "Anfrage" : "Anfragen"} aus Prepped.` : "";
  const f = faellig > 0 ? ` ${faellig} ${faellig === 1 ? "Schritt ist" : "Schritte sind"} fällig.` : "";
  return `${gesamt} ${gesamt === 1 ? "Schule" : "Schulen"} im CRM.${a}${f}`;
}
