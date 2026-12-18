import { vereinfachen } from "@/lib/suche-regeln";

/**
 * Reine Regeln für Aufgaben (ohne Datenbank, gut testbar). Entschieden wird am Server in lib/aufgaben/*, das diese
 * Regeln benutzt. Hier stehen: Status und Priorität, Fristen in Wiener Zeit und die Anzeige-Texte. Die Eingabezeile
 * („Neue Aufgabe anlegen“ mit @person, #projekt, bis Freitag) steht in lib/aufgaben-entwurf.ts.
 */

export const STATUS = ["eingang", "geplant", "in_arbeit", "review", "erledigt"] as const;
export type Status = (typeof STATUS)[number];
export const STATUS_NAME: Record<Status, string> = { eingang: "Eingang", geplant: "Geplant", in_arbeit: "In Arbeit", review: "Review", erledigt: "Erledigt" };
export const istStatus = (w: unknown): w is Status => typeof w === "string" && (STATUS as readonly string[]).includes(w);

export const PRIO = ["hoch", "mittel", "niedrig"] as const;
export type Prio = (typeof PRIO)[number];
export const PRIO_NAME: Record<Prio, string> = { hoch: "Hoch", mittel: "Mittel", niedrig: "Niedrig" };
export const istPrio = (w: unknown): w is Prio => typeof w === "string" && (PRIO as readonly string[]).includes(w);

export const MAX_TITEL = 200;
export const MAX_BESCHREIBUNG = 5000;
export const MAX_KOMMENTAR = 2000;

/** „PRE-138“ */
export const preNummer = (nummer: number): string => `PRE-${nummer}`;

/** „PRE-138“ oder „138“ → 138, sonst null */
export function nummerAus(text: string): number | null {
  const m = /^\s*(?:PRE-)?(\d{1,9})\s*$/i.exec(text);
  return m ? Number(m[1]) : null;
}

/** Offen = nicht erledigt */
export const istOffen = (status: string): boolean => status !== "erledigt";

/** Der nächste Schritt im Board („Weiter nach …“): Erledigt geht zurück nach Review (wieder öffnen) */
export function naechsterStatus(status: Status): Status {
  const i = STATUS.indexOf(status);
  return i < STATUS.length - 1 ? (STATUS[i + 1] as Status) : "review";
}

/** Überfällig: offen und die Frist liegt vor dem heutigen Wiener Tag */
export const istUeberfaellig = (a: { status: string; frist: string | null }, heute: string): boolean => istOffen(a.status) && a.frist !== null && a.frist < heute;

const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Zeichenkette „2026-12-16“ als Kalendertag (Mittag UTC: keine Verschiebung durch Zeitzonen) */
const tagVon = (iso: string): Date => {
  const [j, m, t] = iso.split("-").map(Number);
  return new Date(Date.UTC(j ?? 1970, (m ?? 1) - 1, t ?? 1, 12));
};
export const tageDazu = (iso: string, tage: number): string => new Date(tagVon(iso).getTime() + tage * 86_400_000).toISOString().slice(0, 10);

/** „heute“, „morgen“, „Fr 18.12.“ oder „überfällig seit Mo“ (wie im Entwurf) */
export function fristText(frist: string | null, heute: string, offen = true): string {
  if (!frist) return "ohne Datum";
  if (frist === heute) return "heute";
  if (frist === tageDazu(heute, 1)) return "morgen";
  const d = tagVon(frist);
  const tag = WOCHENTAGE[d.getUTCDay()];
  return frist < heute && offen ? `überfällig seit ${tag}` : `${tag} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
}

/**
 * Datum aus Worten oder Zahlen, von `heute` aus gerechnet: „heute“, „morgen“, „übermorgen“, Wochentag („Freitag“, „fr“ =
 * der nächste, nie heute), „18.12.“ / „18.12.2027“ (ohne Jahr: das nächste Mal, an dem es kommt). null = nicht erkannt.
 */
export function datumAus(wort: string, heute: string): string | null {
  const w = vereinfachen(wort).replace(/[.,;!?]+$/, "");
  if (w === "heute") return heute;
  if (w === "morgen") return tageDazu(heute, 1);
  if (w === "uebermorgen") return tageDazu(heute, 2);
  const dm = /^(\d{1,2})\.(\d{1,2})\.?(\d{4})?$/.exec(wort.trim().replace(/[,;!?]+$/, ""));
  if (dm) {
    const [t, m] = [Number(dm[1]), Number(dm[2])];
    const bauen = (jahr: number) => `${jahr}-${String(m).padStart(2, "0")}-${String(t).padStart(2, "0")}`;
    // Gibt es den Tag wirklich (kein 31.2.)? Das Datum nach dem Bauen muss dasselbe sein.
    const gibt = (iso: string) => {
      const d = tagVon(iso);
      return d.getUTCMonth() + 1 === m && d.getUTCDate() === t;
    };
    if (m < 1 || m > 12) return null;
    if (dm[3]) return gibt(bauen(Number(dm[3]))) ? bauen(Number(dm[3])) : null;
    // Ohne Jahr: das nächste Mal, an dem es den Tag gibt und er nicht vor heute liegt (der 29.2. kommt nur alle 4 Jahre)
    const j0 = Number(heute.slice(0, 4));
    for (let j = j0; j <= j0 + 4; j++) if (gibt(bauen(j)) && bauen(j) >= heute) return bauen(j);
    return null;
  }
  const tage = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  // „di“ und „do“ sind eindeutig, „d“ nicht: ab zwei Buchstaben, und „mo“ muss Montag sein, nicht Mo(nat)
  const i = w.length >= 2 ? tage.findIndex((x) => x.startsWith(w)) : -1;
  if (i < 0) return null;
  return tageDazu(heute, (i - tagVon(heute).getUTCDay() + 7) % 7 || 7);
}

/** Titel einer Aufgabe aus einer Chat-Nachricht: ohne @-Namen, auf eine Zeile, höchstens 70 Zeichen (wie im Entwurf) */
export function titelAusNachricht(text: string, laenge = 70): string {
  const roh = text.replace(/(?<![\p{L}\p{N}_@.])@[\p{L}][\p{L}\p{N}-]*\s?/gu, "").replace(/\s+/g, " ").trim();
  return roh.length <= laenge ? roh : `${roh.slice(0, laenge - 1).trimEnd()}…`;
}

/** Sätze für den Verlauf einer Aufgabe, wenn sich etwas ändert (stehen als „Name + Satz“ da) */
export const aenderungsText = {
  angelegt: () => "hat die Aufgabe angelegt",
  angelegtAusChat: (kanalName: string) => `hat die Aufgabe aus einer Nachricht in #${kanalName} angelegt`,
  status: (von: Status, nach: Status) => `hat den Status geändert: ${STATUS_NAME[von]} → ${STATUS_NAME[nach]}`,
  zustaendig: (name: string | null) => (name ? `hat die Aufgabe ${name} zugewiesen` : "hat die Zuständigkeit entfernt"),
  prio: (p: Prio) => `hat die Priorität auf ${PRIO_NAME[p]} gesetzt`,
  frist: (f: string | null) => (f ? `hat die Frist auf ${f.split("-").reverse().join(".")} gesetzt` : "hat die Frist entfernt"),
  projekt: (name: string | null) => (name ? `hat die Aufgabe nach „${name}“ verschoben` : "hat die Aufgabe aus dem Projekt genommen"),
  titel: () => "hat den Titel geändert",
  beschreibung: () => "hat die Beschreibung geändert",
};
