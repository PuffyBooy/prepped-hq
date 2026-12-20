/**
 * Releases (Etappe 10, docs/SEITEN.md „Releases“): reine Regeln ohne Datenbank und ohne Netz (darum in Tests und im Browser benutzbar).
 * Quelle der Änderungen ist GitHub (gemergte PRs und Tags von PuffyBooy/Prepped, nur lesen).
 */

export const REL_BEREICHE = ["schueler", "lehrkraefte", "admin", "technik"] as const;
export type RelBereich = (typeof REL_BEREICHE)[number];
export const REL_BEREICH_NAME: Record<RelBereich, string> = { schueler: "Schüler", lehrkraefte: "Lehrkräfte", admin: "Admin", technik: "Technik" };
export const istRelBereich = (x: unknown): x is RelBereich => typeof x === "string" && (REL_BEREICHE as readonly string[]).includes(x);

export const MAX_RELEASE_TEXT = 1500;
export const MAX_GITHUB_TEXT = 600;

/** Für Nutzer:innen sichtbar sind Änderungen für Schüler:innen und Lehrkräfte; Admin und Technik bleiben intern (Standard, änderbar) */
export const oeffentlichStandard = (bereich: RelBereich): boolean => bereich === "schueler" || bereich === "lehrkraefte";

const TECHNIK = /\b(docker|ci|test(s)?|e2e|migration|refactor\w*|server|sentry|backup|speicher|update(s)?|deploy\w*|lint|typecheck|abhängigkeit\w*|dependenc\w*|worker|datenbank|cache)\b/i;
const ADMIN = /\b(admin\w*|moderation|meldung\w*|protokoll|dsgvo)\b/i;
const LEHRKRAFT = /(lehrkr[aä]ft\w*|lehrer\w*|klasse\w*|schul(e|en|zugang|zugänge)\b|schulkooperation\w*)/i;

/** Ein Vorschlag für den Bereich (der Mensch kann ihn ändern): Label `bereich:<name>` gewinnt, sonst Stichwörter im Titel */
export function bereichRaten(titel: string, labels: readonly string[] = []): RelBereich {
  for (const l of labels) {
    const m = /^bereich:\s*(.+)$/i.exec(l.trim());
    const roh = m?.[1]?.toLowerCase().replace("ü", "ue").replace("ä", "ae");
    if (roh && istRelBereich(roh)) return roh;
    if (roh === "lehrkraft" || roh === "lehrer") return "lehrkraefte";
    if (roh === "schüler" || roh === "schueler:innen") return "schueler";
  }
  if (ADMIN.test(titel)) return "admin";
  if (LEHRKRAFT.test(titel)) return "lehrkraefte";
  if (TECHNIK.test(titel)) return "technik";
  return "schueler";
}

/**
 * PR-Text für die Anzeige im Editor (Hilfe beim Schreiben des Changelog-Textes), nie als öffentlicher Text. Zeilen mit Verweisen auf
 * Werkzeuge und Sitzungen fliegen raus, Markdown-Überschriften werden glatt, auf 600 Zeichen gekürzt.
 */
export function githubTextKuerzen(body: string | null | undefined): string {
  if (!body) return "";
  const zeilen = body
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/)
    .filter((z) => !/claude\.ai\/code|generated with|co-authored-by|claude-session/i.test(z))
    .map((z) => z.replace(/^#{1,6}\s*/, "").replace(/\*\*/g, "").trim())
    .filter(Boolean);
  const text = zeilen.join(" ").replace(/\s+/g, " ").trim();
  return text.length > MAX_GITHUB_TEXT ? `${text.slice(0, MAX_GITHUB_TEXT - 1).trimEnd()}…` : text;
}

/** Der Text für #releases. Nur der Changelog-Text, den ein Mensch gesehen hat, nie Rohdaten aus GitHub. */
export function releaseChatText(text: string, nummer: number | null): string {
  const k = text.trim();
  return `Neu bei Prepped: ${k}${nummer ? ` (#${nummer})` : ""}`;
}

/** Titel des Social-Entwurfs (höchstens 160 Zeichen wie jeder Post-Titel) */
export function releaseSocialTitel(text: string): string {
  const t = `Neu bei Prepped: ${text.trim().split(/\r?\n/)[0] ?? ""}`;
  return t.length > 160 ? `${t.slice(0, 159).trimEnd()}…` : t;
}

export type ReleaseFilter = { bereich?: RelBereich | null; nurSichtbar?: boolean; suche?: string };

export function releaseFiltern<T extends { bereich: string; oeffentlich: boolean; titel: string; text: string }>(liste: T[], f: ReleaseFilter): T[] {
  const s = (f.suche ?? "").trim().toLowerCase();
  return liste.filter((r) => (!f.bereich || r.bereich === f.bereich) && (!f.nurSichtbar || r.oeffentlich) && (!s || `${r.titel} ${r.text}`.toLowerCase().includes(s)));
}

/** Der Satz unter der Überschrift: „3 neue Änderungen in den letzten 7 Tagen, 2 davon für Nutzer:innen sichtbar.“ */
export function releaseSatz(liste: { gemergtAm: string; oeffentlich: boolean }[], jetzt: Date = new Date()): string {
  const seit = jetzt.getTime() - 7 * 24 * 3_600_000;
  const neu = liste.filter((r) => new Date(r.gemergtAm).getTime() >= seit);
  if (liste.length === 0) return "Noch keine Änderungen aus GitHub.";
  if (neu.length === 0) return "Seit 7 Tagen ist nichts Neues live gegangen.";
  const sichtbar = neu.filter((r) => r.oeffentlich).length;
  return `${neu.length} ${neu.length === 1 ? "Änderung" : "Änderungen"} in den letzten 7 Tagen, ${sichtbar} davon für Nutzer:innen sichtbar.`;
}

/** Kurztext für „Neu bei Prepped“: eine Zeile je Eintrag, gruppiert nach Datum (für „Text kopieren“) */
export function neuBeiPreppedText(eintraege: { gemergtAm: string; text: string }[]): string {
  const tag = (iso: string) => new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
  const sortiert = [...eintraege].sort((a, b) => b.gemergtAm.localeCompare(a.gemergtAm));
  const gruppen = new Map<string, string[]>();
  for (const e of sortiert) gruppen.set(tag(e.gemergtAm), [...(gruppen.get(tag(e.gemergtAm)) ?? []), e.text.trim()]);
  return ["Neu bei Prepped", "", ...[...gruppen].flatMap(([t, zeilen]) => [t, ...zeilen.map((z) => `- ${z}`), ""])].join("\n").trim();
}
