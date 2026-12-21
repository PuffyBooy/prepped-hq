import "server-only";
import { BEREICHE, wirksameStufe, type Stufe } from "@/lib/rechte-regeln";
import type { Zugriff } from "@/lib/rechte";
import { kiBereich, type KiStufe } from "./regeln";

/**
 * Der Zugriff, mit dem eine KI LIEST: dieselbe Person, aber jeder Bereich höchstens auf „lesen“ und nur dort, wo die KI laut
 * Rolle ∩ `ki_recht` ∩ eigener Einschränkung überhaupt etwas darf. So kann selbst ein Fehler in einem Werkzeug nichts schreiben
 * (jede Schreib-Funktion im HQ prüft „schreiben“ und würde ablehnen). Schreiben tut die KI nie: sie legt Entwürfe an, die ein
 * Mensch mit SEINEM Zugriff bestätigt (lib/ki/bestaetigen.ts).
 */
export function nurLesenZugriff(z: Zugriff, stufen: Record<string, KiStufe>): Zugriff {
  const rechte: Partial<Record<string, Stufe>> = {};
  for (const b of BEREICHE) {
    const stufe = stufen[b];
    const darfBereich = kiBereich(b) !== undefined && (stufe === "lesen" || stufe === "entwurf") && wirksameStufe(z.lage, b) !== "keins";
    rechte[b] = darfBereich ? "lesen" : "keins";
  }
  // rolleSchluessel null: Der Owner-Sonderfall („überall voll“) gilt für die KI nicht; Sichtbarkeit (istOwner) bleibt wie bei der Person
  return { ...z, lage: { rolleSchluessel: null, rechte, bereiche: null } };
}
