import { AUSLOESER, FRAGE_TYPEN, UMFRAGE_STATUS, ZIELGRUPPEN, type PreppedUmfrage, umfrageEingabeSchema, type UmfrageEingabe } from "@/lib/prepped-vertrag";

/**
 * Reine Regeln für Umfragen (Etappe 8, docs/SEITEN.md). Die drei festen Regeln (nur mit Zustimmung, nie unter 14, anonym mit Löschung
 * nach 12 Monaten) stehen im VERTRAG (`umfrageRegelnSchema`, lib/prepped-vertrag.ts) und werden hier nur benutzt, nicht neu erfunden.
 */

export const AUSLOESER_NAME: Record<(typeof AUSLOESER)[number], string> = { nach_erster_lernseite: "Nach der ersten Lernseite", nach_tutor_chat: "Nach einem Tutor-Chat", nach_7_tagen: "Nach 7 Tagen", beim_abmelden: "Beim Abmelden" };
export const ZIELGRUPPE_NAME: Record<(typeof ZIELGRUPPEN)[number], string> = { schueler_ab14: "Schüler:innen ab 14", lehrkraefte: "Lehrkräfte", alle_ab14: "Alle ab 14" };
export const FRAGE_TYP_NAME: Record<(typeof FRAGE_TYPEN)[number], string> = { skala: "Skala 1 bis 5", auswahl: "Auswahl", freitext: "Freitext" };
export const UMFRAGE_STATUS_NAME: Record<(typeof UMFRAGE_STATUS)[number], string> = { entwurf: "Entwurf", aktiv: "Läuft", pausiert: "Pausiert", beendet: "Beendet" };

export const REGELN_SATZ = "Nur mit Zustimmung, nie unter 14 (Konten unter 14 werden technisch ausgeschlossen), anonym, Löschung nach 12 Monaten.";

/** Rücklauf = Antworten / gezeigt (0 bis 1); null, wenn noch niemandem gezeigt */
export const ruecklauf = (u: Pick<PreppedUmfrage, "gezeigt" | "antworten">): number | null => (u.gezeigt > 0 ? Math.min(1, u.antworten / u.gezeigt) : null);

/** Kann der Status wechseln? Beendet ist endgültig; Entwurf wird nur gestartet. */
export function statusWechselErlaubt(von: PreppedUmfrage["status"], nach: "aktiv" | "pausiert" | "beendet"): boolean {
  if (von === "beendet") return false;
  if (nach === "aktiv") return von === "pausiert" || von === "entwurf";
  if (nach === "pausiert") return von === "aktiv";
  return true;
}

/**
 * Prüft eine neue Umfrage gegen den Vertrag. Die Eingabe aus dem Formular bekommt die festen Regeln IMMER vom Code (nie aus dem
 * Browser): Selbst wenn jemand eine Zielgruppe „unter 14“ oder „ohne Zustimmung“ schickt, ändert das nichts, denn es gibt sie im
 * Schema gar nicht und `mindestAlter` ist fest 14.
 */
export function umfragePruefen(roh: unknown): { ok: true; umfrage: UmfrageEingabe } | { ok: false; fehler: string } {
  const r = umfrageEingabeSchema.safeParse(roh);
  return r.success ? { ok: true, umfrage: r.data } : { ok: false, fehler: r.error.issues[0]?.message ?? "Die Umfrage stimmt nicht." };
}

export function umfragenSatz(laufend: number, antworten: number): string {
  if (laufend === 0) return "Keine Umfrage läuft gerade.";
  return `${laufend} ${laufend === 1 ? "Umfrage läuft" : "Umfragen laufen"}, bisher ${antworten.toLocaleString("de-AT")} anonyme ${antworten === 1 ? "Antwort" : "Antworten"}.`;
}
