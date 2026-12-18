import { STATUS, type Status } from "@/lib/aufgaben-regeln";

/**
 * Reine Logik des Boards (ohne React, gut testbar): Filter, Gruppen und die Tastatur-Steuerung („Leertaste greift,
 * Pfeil links/rechts verschiebt, Leertaste setzt ab, Escape bricht ab“). Ziehen mit der Maus nutzt dieselben Regeln.
 */

export type Bereich = { art: "meine" | "heute" | "ueber" | "alle" | "neu" } | { art: "projekt"; id: string };

type Filterbar = { status: string; frist: string | null; zustaendigId: string | null; projektId: string | null; neu: boolean; titel: string; nummer: number };

export function passtInBereich(a: Filterbar, b: Bereich, ich: string, heute: string): boolean {
  const offen = a.status !== "erledigt";
  switch (b.art) {
    case "meine": return a.zustaendigId === ich;
    case "heute": return offen && a.frist === heute;
    case "ueber": return offen && a.frist !== null && a.frist < heute;
    case "neu": return a.neu;
    case "alle": return true;
    case "projekt": return a.projektId === b.id;
  }
}

/** Suche im Titel und in der Nummer („PRE-138“ oder „138“), Groß/Klein egal */
export function passtZurSuche(a: Pick<Filterbar, "titel" | "nummer">, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || `pre-${a.nummer} ${a.titel}`.toLowerCase().includes(s);
}

/** Die Spalte neben `status`: richtung −1 = links, +1 = rechts; am Rand bleibt sie stehen */
export function nachbarStatus(status: Status, richtung: -1 | 1): Status {
  const i = STATUS.indexOf(status);
  return STATUS[Math.min(STATUS.length - 1, Math.max(0, i + richtung))] as Status;
}

/** Sortierung in einer Spalte: Hoch zuerst, dann früheste Frist (ohne Frist zuletzt), dann neueste Nummer */
export function ordnen<T extends { prio: string; frist: string | null; nummer: number }>(liste: readonly T[]): T[] {
  const rang = (p: string) => (p === "hoch" ? 0 : p === "mittel" ? 1 : 2);
  return [...liste].sort((a, b) => rang(a.prio) - rang(b.prio) || (a.frist ?? "9999").localeCompare(b.frist ?? "9999") || b.nummer - a.nummer);
}

/** Ergebnis einer Bewegung: `nach` = neue Spalte, `geaendert` = wirklich verschoben (sonst nichts senden) */
export function verschieben(von: Status, nach: Status): { nach: Status; geaendert: boolean } {
  return { nach, geaendert: von !== nach };
}
