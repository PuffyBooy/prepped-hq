import "server-only";
import { z } from "zod";
import type { Zugriff } from "@/lib/rechte";
import type { Rueckgaengig } from "./automatik-regeln";

/** Gemeinsame Bausteine der KI-Werkzeuge (werkzeuge.ts und werkzeuge-aktionen.ts). Eigene Datei, damit es keinen Import-Kreis gibt. */

export type Kontext = { z: Zugriff; jetzt: Date };
export type Ausgang = { daten: unknown; was: string; ziel?: string; entwurf?: EntwurfNutzlast; undo?: Rueckgaengig };

export type EntwurfNutzlast =
  | { art: "aufgabe"; titel: string; beschreibung: string; zustaendigId: string | null; zustaendigName: string | null; frist: string | null; prio: string }
  | { art: "social"; titel: string; text: string; format: string; kanaele: string[] }
  | { art: "chat"; kanalId: string; kanalName: string; text: string }
  | { art: "postfach"; gespraechId: string; betreff: string; text: string }
  | { art: "werkzeug"; name: string; args: Record<string, unknown>; anzeige?: string };

/** Was ein Mensch im HQ sieht, bevor er bestätigt: Ziel (kurz, mit Empfänger/Ziel) und der ganze Wortlaut */
export type Vorschau = { ziel: string; text: string };

export type Werkzeug = {
  name: string;
  titel: string;
  beschreibung: string;
  /** Bereich aus der Rechte-Matrix; „allgemein“ = braucht kein Bereichsrecht */
  bereich: string;
  /** lesen = nur lesen; entwurf = legt einen Entwurf an; schreiben = ändert etwas (automatisch oder nach Bestätigung, je nach Einstellung „Automatik“) */
  art: "lesen" | "entwurf" | "schreiben";
  /**
   * Nur mit menschlicher Bestätigung (Senden, Veröffentlichen, Löschen, Einladen, Rechte): Der Server macht daraus IMMER einen Entwurf,
   * auch wenn die gespeicherte Stufe „automatisch“ wäre. Nur bei art „schreiben“.
   */
  nurFragen?: boolean;
  /** Wirkt nach außen, „automatisch“ ist aber erlaubt, wenn die Person es selbst einschaltet (Start: fragen). Nur bei art „schreiben“. */
  eigenwahl?: boolean;
  eingabe: z.ZodType;
  ausfuehren: (k: Kontext, args: never) => Promise<Ausgang>;
  /** Prüft Ziel und Sichtbarkeit (mit dem Nur-Lesen-Zugriff der KI) und sagt klar, WAS passieren würde. Ändert nichts. */
  vorschau?: (k: Kontext, args: never) => Promise<Vorschau>;
};

export const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-TT angeben.").refine((s) => new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), "Dieses Datum gibt es nicht.");
export const uhrzeit = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Uhrzeit als HH:MM angeben.");
export const kurz = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function definiere<S extends z.ZodType>(w: Omit<Werkzeug, "ausfuehren" | "eingabe" | "vorschau"> & { eingabe: S; ausfuehren: (k: Kontext, args: z.infer<S>) => Promise<Ausgang>; vorschau?: (k: Kontext, args: z.infer<S>) => Promise<Vorschau> }): Werkzeug {
  return w as unknown as Werkzeug;
}
