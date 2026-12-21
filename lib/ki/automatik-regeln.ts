/**
 * Reine Regeln für „Automatik“ (ohne Datenbank, gut testbar): Was darf die KI einer Person bei einer SCHREIBENDEN Aktion allein tun?
 * Drei Einstellungen je Aktion: automatisch (sofort, mit „Rückgängig“), fragen (Entwurf, ein Mensch bestätigt) oder aus.
 * Neu verbundene KIs starten überall mit „fragen“. Nach außen geht nie etwas automatisch (Senden, Veröffentlichen, Löschen,
 * Rollen und Zugänge gibt es als Schreib-Aktion gar nicht).
 */

export type AutoStufe = "auto" | "fragen" | "aus";
export const AUTO_STUFEN: readonly AutoStufe[] = ["auto", "fragen", "aus"];
export const istAutoStufe = (x: unknown): x is AutoStufe => typeof x === "string" && (AUTO_STUFEN as readonly string[]).includes(x);
export const STANDARD_AUTO: AutoStufe = "fragen";

/** Höchstens so viele automatische Änderungen je Person und Stunde; danach wird aus „automatisch“ ein Entwurf (Schutz vor Fehlschleifen) */
export const BREMSE_PRO_STUNDE = 30;

export type AutoAktion = { werkzeug: string; name: string; info: string; bereich: string };

export const AUTO_AKTIONEN: readonly AutoAktion[] = [
  { werkzeug: "aufgabe_anlegen", name: "Aufgaben anlegen", info: "Neue Aufgabe mit Titel, Frist, Person. Rückgängig löscht sie wieder.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_aendern", name: "Aufgaben ändern", info: "Titel, Beschreibung, Frist, Priorität, Person. Rückgängig stellt die alten Werte her.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_erledigen", name: "Aufgaben abhaken und verschieben", info: "Status setzen, zum Beispiel erledigt. Rückgängig stellt den alten Status her.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_kommentieren", name: "Aufgaben kommentieren", info: "Kommentar im Verlauf. Lässt sich nicht automatisch zurücknehmen.", bereich: "aufgaben" },
  { werkzeug: "wissen_schreiben", name: "Wissen-Seiten schreiben", info: "Seite anlegen oder ergänzen. Rückgängig löscht neue Seiten (Owner/Admin) oder stellt den alten Text her.", bereich: "wissen" },
  { werkzeug: "video_beschreiben", name: "Videos in der Videodatenbank beschreiben", info: "Thema, Stil, Stimme, Skript und Stand eines hochgeladenen Videos setzen. Rückgängig stellt die alten Angaben her.", bereich: "social" },
  { werkzeug: "video_hochladelink", name: "Video selbst hochladen (Hochlade-Link)", info: "Die KI bekommt einen einmaligen 30-Minuten-Link und lädt ein fertiges Video in die Videodatenbank. Es wartet auf deine Freigabe. Damit die KI den Link sieht, muss das auf „Automatisch“ stehen. Lässt sich nicht zurücknehmen, aber du kannst das Video löschen.", bereich: "social" },
  { werkzeug: "termin_anlegen", name: "Termine anlegen", info: "Neuer Termin im Kalender (Standard: nur für dich sichtbar). Rückgängig löscht ihn wieder.", bereich: "kalender" },
];
export const autoAktion = (werkzeug: string): AutoAktion | undefined => AUTO_AKTIONEN.find((a) => a.werkzeug === werkzeug);

/** Gespeicherte Einstellungen lesen; Unbekanntes und Kaputtes wird ignoriert (dann gilt „fragen“) */
export function autoAusWert(wert: unknown): Record<string, AutoStufe> {
  const r: Record<string, AutoStufe> = {};
  if (typeof wert !== "object" || wert === null || Array.isArray(wert)) return r;
  for (const [k, v] of Object.entries(wert as Record<string, unknown>)) if (autoAktion(k) && istAutoStufe(v)) r[k] = v;
  return r;
}

export type Entscheidung = { was: "ausfuehren" | "entwurf" | "abweisen"; grund?: string };

export function entscheide(e: { stufe: AutoStufe; pausiert: boolean; anzahlLetzteStunde: number }): Entscheidung {
  if (e.pausiert) return { was: "abweisen", grund: "Der Owner hat alle KI-Aktionen pausiert." };
  if (e.stufe === "aus") return { was: "abweisen", grund: "Diese Aktion ist für deine KI ausgeschaltet." };
  if (e.stufe === "fragen") return { was: "entwurf" };
  if (e.anzahlLetzteStunde >= BREMSE_PRO_STUNDE) return { was: "entwurf", grund: `Bremse: mehr als ${BREMSE_PRO_STUNDE} automatische Änderungen in einer Stunde.` };
  return { was: "ausfuehren" };
}

/** Wie ein Rückgängig-Schritt gespeichert wird (in `ki_aktion.payload_json`) */
export type Rueckgaengig =
  | { art: "aufgabe_anlegen"; id: string }
  | { art: "aufgabe_felder"; id: string; vorher: { titel?: string; beschreibung?: string; zustaendigId?: string | null; frist?: string | null; prio?: "hoch" | "mittel" | "niedrig" } }
  | { art: "termin_angelegt"; id: string }
  | { art: "wissen_angelegt"; id: string }
  | { art: "wissen_inhalt"; id: string; titel: string; inhalt: string }
  | { art: "video_felder"; id: string; vorher: { motiv: string; stil: string; thema: string; stimme: string; skript: string; videoStatus: string; verwendetAm: string | null } }
  | { art: "aufgabe_status"; id: string; von: "eingang" | "geplant" | "in_arbeit" | "review" | "erledigt" };
