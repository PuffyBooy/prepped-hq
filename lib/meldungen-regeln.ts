import type { Meldung, MeldungEntscheidung } from "@/lib/prepped-vertrag";

/**
 * Reine Regeln für Meldungen & Moderation (Etappe 8, docs/SEITEN.md): 24-Stunden-Frist, Alarm, Reihenfolge, Texte. Ohne Datenbank
 * und ohne Netz, darum gut testbar. Das HQ zeigt zu einer Meldung NIE den Inhalt, nur Art, Grund, Melder-Rolle, Schule und Zeit.
 */

export const FRIST_STUNDEN = 24;
/** Wie viele Stunden vor Fristende der Alarm kommt */
export const ALARM_VORLAUF_STUNDEN = 4;
export const GRUND_MIN = 10;

export const ART_NAME: Record<Meldung["art"], string> = { lernseite: "Lernseite", upload: "Upload", kommentar: "Kommentar", name: "Name", tutor_antwort: "Tutor-Antwort" };
export const VON_NAME: Record<Meldung["von"], string> = { schueler: "Schüler:in", lehrkraft: "Lehrkraft", schul_admin: "Schul-Admin", system: "Vorprüfung" };
export const STATUS_NAME: Record<Meldung["status"], string> = { offen: "offen", in_pruefung: "in Prüfung", entschieden: "entschieden" };
export const ENTSCHEIDUNG_NAME: Record<MeldungEntscheidung, string> = {
  freigeben: "Freigegeben", ausblenden: "Ausgeblendet", loeschen: "Gelöscht", verwarnen: "Konto verwarnt", an_admin: "An Prepped-Admin übergeben",
};
/** Knopf-Beschriftung */
export const ENTSCHEIDUNG_KNOPF: Record<MeldungEntscheidung, string> = {
  freigeben: "Freigeben", ausblenden: "Ausblenden", loeschen: "Löschen", verwarnen: "Konto verwarnen", an_admin: "An Prepped-Admin übergeben",
};
export const ENTSCHEIDUNG_WIRKUNG: Record<MeldungEntscheidung, string> = {
  freigeben: "Der Inhalt bleibt sichtbar, die Meldung ist abgeschlossen.",
  ausblenden: "Der Inhalt ist für andere nicht mehr sichtbar, bleibt aber in Prepped erhalten.",
  loeschen: "Der Inhalt wird in Prepped gelöscht. Das lässt sich nicht rückgängig machen.",
  verwarnen: "Das Konto bekommt eine Verwarnung in Prepped. Der Inhalt bleibt, wie er ist.",
  an_admin: "Die Meldung geht an den Prepped-Admin (Alex) zur Entscheidung. Das HQ entscheidet hier nichts.",
};
/** Welche Entscheidungen verlangen einen Grund (alle außer „Freigeben“) */
export const brauchtGrund = (e: MeldungEntscheidung): boolean => e !== "freigeben";

export type FristStufe = "erledigt" | "ueberfaellig" | "bald" | "ok";
export type FristStand = { stufe: FristStufe; /** Minuten bis Fristende, negativ = überfällig */ restMin: number; endeAm: Date };

/** Fristende = Meldezeit + 24 Stunden. Entschiedene Meldungen sind „erledigt“. */
export function fristStand(gemeldetAm: Date | string, entschieden: boolean, jetzt: Date = new Date()): FristStand {
  const ende = new Date(new Date(gemeldetAm).getTime() + FRIST_STUNDEN * 3_600_000);
  const restMin = Math.floor((ende.getTime() - jetzt.getTime()) / 60_000);
  if (entschieden) return { stufe: "erledigt", restMin, endeAm: ende };
  return { stufe: restMin < 0 ? "ueberfaellig" : restMin <= ALARM_VORLAUF_STUNDEN * 60 ? "bald" : "ok", restMin, endeAm: ende };
}

export function fristText(s: FristStand): string {
  if (s.stufe === "erledigt") return "entschieden";
  const m = Math.abs(s.restMin);
  const t = m >= 60 ? `${Math.floor(m / 60)} Std ${m % 60} Min` : `${m} Min`;
  return s.restMin < 0 ? `${t} überfällig` : `noch ${t}`;
}

/** Wartezeit seit der Meldung, z. B. „5 Std“ oder „2 Tage“ */
export function seitText(gemeldetAm: Date | string, jetzt: Date = new Date()): string {
  const min = Math.max(0, Math.floor((jetzt.getTime() - new Date(gemeldetAm).getTime()) / 60_000));
  if (min < 60) return `${min} Min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} Std`;
  return `${Math.floor(min / 1440)} Tage`;
}

/** Reihenfolge: von der Vorprüfung gesperrte zuerst, dann die ältesten; Entschiedene ans Ende */
export function meldungenSortieren<T extends Pick<Meldung, "vorpruefungGesperrt" | "gemeldetAm" | "status">>(liste: T[]): T[] {
  const rang = (m: T) => (m.status === "entschieden" ? 2 : m.vorpruefungGesperrt ? 0 : 1);
  return [...liste].sort((a, b) => rang(a) - rang(b) || new Date(a.gemeldetAm).getTime() - new Date(b.gemeldetAm).getTime());
}

export function meldungenSatz(offen: number, aeltesteMin: number | null): string {
  if (offen === 0) return "Keine offenen Meldungen.";
  const wart = aeltesteMin === null ? "" : ` Die älteste wartet ${seitText(new Date(Date.now() - aeltesteMin * 60_000))}.`;
  return `${offen} ${offen === 1 ? "offene Meldung" : "offene Meldungen"}.${wart}`;
}

/** Alarmtexte (Worker). `schluessel`/`zeitraum` sind der Merkzettel, damit niemand doppelt benachrichtigt wird. */
export function fristAlarm(nummer: string, stufe: FristStufe): { schluessel: string; text: string } | null {
  if (stufe === "bald") return { schluessel: `meldung-bald:${nummer}`, text: `Meldung ${nummer}: Die 24-Stunden-Frist läuft in weniger als ${ALARM_VORLAUF_STUNDEN} Stunden ab.` };
  if (stufe === "ueberfaellig") return { schluessel: `meldung-ueber:${nummer}`, text: `Meldung ${nummer}: Die 24-Stunden-Frist ist überschritten.` };
  return null;
}

// ---------- Moderationsregeln (docs/SEITEN.md, Stand wie im Entwurf) ----------

export const MODERATIONSREGELN: { nr: number; titel: string; text: string }[] = [
  { nr: 1, titel: "Frist", text: "Jede Meldung innerhalb von 24 Stunden bearbeiten. Von der Vorprüfung gesperrte Uploads zuerst." },
  { nr: 2, titel: "Notdienst", text: "Am Wochenende und von 24. bis 26.12. ist Lena im Notdienst, Vertretung Alex." },
  { nr: 3, titel: "Inhalte", text: "Den Inhalt sieht nur, wer ihn zur Entscheidung braucht, im Prepped-Admin und mit Grund. Das HQ zeigt keine Inhalte. Nichts kopieren, nichts herunterladen." },
  { nr: 4, titel: "Entscheidung", text: "Außer „Freigeben“ braucht jede Entscheidung einen Grund. Er steht im HQ-Protokoll und im Prepped-Protokoll." },
];

export const NOTFALL_TEXT = "Strafbare Inhalte (z. B. Gewaltandrohung, Darstellungen von Minderjährigen, Erpressung): sofort sperren, nichts weiterleiten oder herunterladen, Alex informieren. Alex entscheidet über Anzeige und Meldung an Behörden.";

/** Antwortvorlagen: gehen als Mitteilung in der App an die meldende Person, ohne Angaben zu anderen Personen */
export const ANTWORT_VORLAGEN: { id: string; titel: string; text: string }[] = [
  { id: "danke", titel: "Danke, geprüft und entfernt", text: "Danke für deine Meldung. Wir haben den Inhalt geprüft und entfernt." },
  { id: "kein-verstoss", titel: "Geprüft, kein Verstoß", text: "Danke für deine Meldung. Wir haben den Inhalt geprüft. Er verstößt nicht gegen unsere Regeln und bleibt deshalb sichtbar." },
  { id: "in-pruefung", titel: "Wird geprüft", text: "Danke für deine Meldung. Wir kümmern uns darum und melden uns, sobald wir entschieden haben." },
];
