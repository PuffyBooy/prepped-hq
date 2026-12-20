/** Reine Regeln für Roadmap & Wünsche (Etappe 8). Ohne Datenbank, gut testbar. */

export const WUNSCH_STATUS = ["neu", "geprueft", "geplant", "abgelehnt", "live"] as const;
export type WunschStatus = (typeof WUNSCH_STATUS)[number];
export const istWunschStatus = (w: unknown): w is WunschStatus => typeof w === "string" && (WUNSCH_STATUS as readonly string[]).includes(w);
export const WUNSCH_STATUS_NAME: Record<WunschStatus, string> = { neu: "Neu", geprueft: "Geprüft", geplant: "Geplant", abgelehnt: "Abgelehnt", live: "Live" };
export const OFFENE_WUNSCH_STATUS: WunschStatus[] = ["neu", "geprueft", "geplant"];

export const WUNSCH_QUELLEN = ["feedback", "mail", "schule", "umfrage", "team"] as const;
export type WunschQuelle = (typeof WUNSCH_QUELLEN)[number];
export const WUNSCH_QUELLE_NAME: Record<WunschQuelle, string> = { feedback: "Feedback in Prepped", mail: "Mail", schule: "Schule", umfrage: "Umfrage", team: "Team" };
export const WUNSCH_ROLLE_NAME: Record<string, string> = { schueler: "Schüler:in", lehrkraft: "Lehrkraft", schul_admin: "Schul-Admin", unbekannt: "unbekannt", team: "Team" };

export const THEMA_STATUS = ["geplant", "laufend", "fertig"] as const;
export type ThemaStatus = (typeof THEMA_STATUS)[number];
export const THEMA_STATUS_NAME: Record<ThemaStatus, string> = { geplant: "Geplant", laufend: "Läuft", fertig: "Fertig" };

/** „2027-Q1“ */
export const istZeitraum = (w: unknown): w is string => typeof w === "string" && /^20\d{2}-Q[1-4]$/.test(w);
export const zeitraumName = (z: string): string => (istZeitraum(z) ? `${z.slice(6)}. Quartal ${z.slice(0, 4)}` : z);
export const zeitraumVon = (tag: string): string => `${tag.slice(0, 4)}-Q${Math.floor((Number(tag.slice(5, 7)) - 1) / 3) + 1}`;
/** Nächste Quartale ab `tag` (für die Auswahl) */
export function naechsteZeitraeume(tag: string, n = 5): string[] {
  let j = Number(tag.slice(0, 4));
  let q = Math.floor((Number(tag.slice(5, 7)) - 1) / 3) + 1;
  const r: string[] = [];
  for (let i = 0; i < n; i++) { r.push(`${j}-Q${q}`); if (++q > 4) { q = 1; j++; } }
  return r;
}

/** Fortschritt eines Themas aus den verknüpften Aufgaben (Status „erledigt“ zählt). Keine Aufgaben: null (kein Prozentwert erfinden). */
export function fortschritt(aufgabenStatus: string[]): { prozent: number; erledigt: number; gesamt: number } | null {
  if (aufgabenStatus.length === 0) return null;
  const erledigt = aufgabenStatus.filter((s) => s === "erledigt").length;
  return { prozent: Math.round((erledigt / aufgabenStatus.length) * 100), erledigt, gesamt: aufgabenStatus.length };
}

/** „Als live markieren“: erlaubt aus Neu, Geprüft, Geplant. Abgelehnte Wünsche kommen nicht live. */
export const kannLive = (s: WunschStatus): boolean => s === "neu" || s === "geprueft" || s === "geplant";
/** Nutzer:innen benachrichtigen: nur live, mit Prepped-ID, mit Stimmen, noch nicht gemeldet */
export const kannBenachrichtigen = (w: { status: string; externId: string | null; stimmen: number; liveGemeldetAm: Date | string | null }): boolean =>
  w.status === "live" && Boolean(w.externId) && w.stimmen > 0 && !w.liveGemeldetAm;

export function wuenscheSatz(offen: number, neu: number): string {
  if (offen === 0) return "Keine offenen Wünsche.";
  return `${offen} offene ${offen === 1 ? "Wunsch" : "Wünsche"}, davon ${neu} neu.`;
}
