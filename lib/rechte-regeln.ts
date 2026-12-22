/**
 * Reine Rechte-Regeln (ohne Datenbank, darum in Tests und im Browser benutzbar).
 * Entschieden wird am Server in lib/rechte.ts, das diese Regeln benutzt. Hier steht nur die Logik und die
 * Standard-Matrix (Bereich × Rolle, Stufe voll | lesen | keins, docs/ARCHITEKTUR.md).
 */

export type Stufe = "voll" | "lesen" | "keins";
export type Aktion = "lesen" | "schreiben";

/** Die Bereiche sind die Menüpunkte (docs/ARCHITEKTUR.md, Abschnitt „Rechte“) */
export const BEREICHE = [
  "heute", "chat", "aufgaben", "kalender",
  "social", "marke", "postfach", "meldungen", "schulen", "wissen",
  "zahlen", "server", "ki", "bericht", "roadmap", "umfragen", "releases", "foerderungen", "nutzer", "team",
] as const;
export type Bereich = (typeof BEREICHE)[number];

export const istBereich = (wert: unknown): wert is Bereich => typeof wert === "string" && (BEREICHE as readonly string[]).includes(wert);

export type StandardRolle = { schluessel: string; name: string; gesperrt: boolean };

/** Reihenfolge wie in der Matrix unten und im Entwurf (Team.dc.html) */
export const STANDARD_ROLLEN: StandardRolle[] = [
  { schluessel: "owner", name: "Owner", gesperrt: true },
  { schluessel: "admin", name: "Admin", gesperrt: false },
  { schluessel: "entwicklung", name: "Entwicklung", gesperrt: false },
  { schluessel: "social", name: "Social Media", gesperrt: false },
  { schluessel: "support", name: "Support", gesperrt: false },
  { schluessel: "extern", name: "Extern", gesperrt: false },
  { schluessel: "lesen", name: "Nur lesen", gesperrt: false },
];

/**
 * Standard-Matrix. Pro Bereich eine Zeichenkette mit einem Buchstaben je Rolle, in der Reihenfolge von
 * STANDARD_ROLLEN: v = voll, l = lesen, k = keins.
 *
 * Quelle: die Matrix im Entwurf (Team.dc.html), für die Bereiche zusammengefasst. Wo der Entwurf Extern mehr gibt
 * (z. B. Heute, Chat), gilt der Plan: Extern sieht im Menü nur Social Media und Marken-Ordner (docs/PLAN.md, Etappe 1).
 * Annahmen, die der Entwurf nicht zeigt (Meldungen, Schulen, Bericht, Roadmap, Umfragen, Releases, Förderungen):
 * ruhig gewählt, Alex ändert sie unter Team & Zugänge → Rechte.
 */
const STANDARD: Record<Bereich, string> = {
  //            owner admin entw social support extern lesen
  heute:        "vvvvvkl",
  chat:         "vvvvvkl",
  aufgaben:     "vvvvvkl",
  kalender:     "vvvvvkl",
  social:       "vvlvlvl",
  marke:        "vvlvlvl",
  postfach:     "vvllvkl",
  meldungen:    "vvkkvkk",
  schulen:      "vvkklkk",
  wissen:       "vvvvvkl",
  zahlen:       "vvlllkl",
  server:       "vvvkkkk",
  ki:           "vvvvvkl",
  bericht:      "vvlllkl",
  roadmap:      "vvvllkl",
  umfragen:     "vvlkkkk",
  releases:     "vvvllkl",
  foerderungen: "vvkkkkk",
  nutzer:       "vvlkvkk",
  team:         "vvkkkkk",
};

const STUFE_VON_BUCHSTABE: Record<string, Stufe> = { v: "voll", l: "lesen", k: "keins" };

/** Standard-Stufe einer festen Rolle für einen Bereich */
export function standardStufe(rolleSchluessel: string, bereich: Bereich): Stufe {
  const index = STANDARD_ROLLEN.findIndex((r) => r.schluessel === rolleSchluessel);
  if (index < 0) return "keins";
  return STUFE_VON_BUCHSTABE[STANDARD[bereich][index] ?? "k"] ?? "keins";
}

/** Start für eine neue eigene Rolle: wie „Nur lesen“ (docs/SEITEN.md, Team & Zugänge) */
export const START_STUFE_EIGENE_ROLLE = (bereich: Bereich): Stufe => standardStufe("lesen", bereich);

const RANG: Record<Stufe, number> = { keins: 0, lesen: 1, voll: 2 };

/** Reicht die Stufe für die Aktion? Lesen braucht mindestens „lesen“, Schreiben braucht „voll“. */
export function stufeGenuegt(stufe: Stufe, aktion: Aktion): boolean {
  return RANG[stufe] >= (aktion === "lesen" ? RANG.lesen : RANG.voll);
}

export type Rechtelage = {
  rolleSchluessel: string | null;
  /** Stufen der Rolle aus der Datenbank (Bereich → Stufe); fehlt ein Bereich, gilt „keins“ */
  rechte: Partial<Record<string, Stufe>>;
  /** schränkt die Rolle für dieses Konto ein (aus der Einladung); null oder leer = alles, was die Rolle darf */
  bereiche: readonly string[] | null;
};

/**
 * Die Stufe, die ein Konto in einem Bereich wirklich hat.
 * - Owner hat überall „voll“ (fest im Code, nicht über die Datenbank änderbar).
 * - Sonst gilt die Stufe der Rolle, aber nur in den Bereichen, die das Konto laut Einladung haben darf.
 */
export function wirksameStufe(lage: Rechtelage, bereich: string): Stufe {
  if (!istBereich(bereich)) return "keins";
  if (lage.rolleSchluessel === "owner") return "voll";
  if (lage.bereiche && lage.bereiche.length > 0 && !lage.bereiche.includes(bereich)) return "keins";
  return lage.rechte[bereich] ?? "keins";
}

export function darfRegel(lage: Rechtelage, bereich: string, aktion: Aktion): boolean {
  return stufeGenuegt(wirksameStufe(lage, bereich), aktion);
}

/** Alle Bereiche, die man sehen darf (für das Menü und die Vorschau „So sieht das Menü für diese Rolle aus“) */
export function sichtbareBereiche(lage: Rechtelage): Bereich[] {
  return BEREICHE.filter((b) => darfRegel(lage, b, "lesen"));
}

/** Darf das Konto herein? „aktiv“, oder „gesperrt“ mit einer vorübergehenden Sperre, deren Datum vorbei ist. */
export function kontoOffen(status: string, gesperrtBis: Date | null, jetzt: Date = new Date()): boolean {
  if (status === "aktiv") return true;
  return status === "gesperrt" && gesperrtBis !== null && gesperrtBis.getTime() <= jetzt.getTime();
}
