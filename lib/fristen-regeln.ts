import { tageDazu } from "@/lib/aufgaben-regeln";

/**
 * Reine Regeln für Fristen und Förderanträge (ohne Datenbank, gut testbar). Entschieden wird am Server in lib/fristen/*,
 * das diese Regeln benutzt. Hier stehen: Status und erlaubte Übergänge, die Erinnerungslogik (7 und 1 Tag vorher), das
 * 90-Tage-Fenster, die Unterlagen-Checkliste und die Anzeige-Texte. Alle Tage sind Wiener Kalendertage („2026-12-16“).
 */

export const ANTRAG_STATUS = ["idee", "in_arbeit", "eingereicht", "zusage", "absage"] as const;
export type AntragStatus = (typeof ANTRAG_STATUS)[number];
export const ANTRAG_STATUS_NAME: Record<AntragStatus, string> = { idee: "Idee", in_arbeit: "In Arbeit", eingereicht: "Eingereicht", zusage: "Zusage", absage: "Absage" };
export const istAntragStatus = (w: unknown): w is AntragStatus => typeof w === "string" && (ANTRAG_STATUS as readonly string[]).includes(w);

/** Status-Punkt der Oberfläche (Punkt + Wort, nie nur Farbe) */
export const ANTRAG_STATUS_ART: Record<AntragStatus, "neutral" | "warnung" | "aktiv" | "ok" | "kritisch"> = {
  idee: "neutral", in_arbeit: "warnung", eingereicht: "aktiv", zusage: "ok", absage: "kritisch",
};

/**
 * Erlaubte Statusübergänge. Vorwärts: Idee → In Arbeit → Eingereicht → Zusage oder Absage. Zurück nur dort, wo man sich
 * korrigiert oder es nochmal versucht: In Arbeit → Idee, Eingereicht → In Arbeit, Zusage → Eingereicht (vertippt),
 * Absage → Eingereicht (vertippt) oder In Arbeit (neuer Anlauf). Eine Idee wird nie direkt eingereicht oder entschieden.
 */
const UEBERGAENGE: Record<AntragStatus, readonly AntragStatus[]> = {
  idee: ["in_arbeit"],
  in_arbeit: ["idee", "eingereicht"],
  eingereicht: ["in_arbeit", "zusage", "absage"],
  zusage: ["eingereicht"],
  absage: ["eingereicht", "in_arbeit"],
};
export const erlaubteUebergaenge = (von: AntragStatus): readonly AntragStatus[] => UEBERGAENGE[von];
export const uebergangErlaubt = (von: AntragStatus, nach: AntragStatus): boolean => UEBERGAENGE[von].includes(nach);

export const ANTRAG_ART = ["foerderung", "wettbewerb", "credits"] as const;
export type AntragArt = (typeof ANTRAG_ART)[number];
export const ANTRAG_ART_NAME: Record<AntragArt, string> = { foerderung: "Förderung", wettbewerb: "Wettbewerb", credits: "Credits" };
export const istAntragArt = (w: unknown): w is AntragArt => typeof w === "string" && (ANTRAG_ART as readonly string[]).includes(w);

export const FRIST_ART = ["antrag", "termin"] as const;
export type FristArt = (typeof FRIST_ART)[number];

export const MAX_TITEL = 160;
export const MAX_TEXT = 120;
export const MAX_NOTIZ = 5000;
export const MAX_UNTERLAGEN = 30;

/** Fenster der Fristen-Leiste (docs/SEITEN.md: nächste 90 Tage) */
export const LEISTE_TAGE = 90;
/** Erinnerungen vor der Frist (docs/PLAN.md: 7 und 1 Tag vorher) */
export const ERINNERN_STANDARD: readonly number[] = [7, 1];
/** Erinnerungen kommen nicht mitten in der Nacht: frühestens ab dieser Stunde Wiener Zeit */
export const ERINNERN_AB_STUNDE = 7;
export const erinnernErlaubt = (wienerStunde: number): boolean => wienerStunde >= ERINNERN_AB_STUNDE;

/** Ab so vielen Tagen bis zur Frist wird sie hervorgehoben (wie im Entwurf: weniger als 7 Tage) */
export const NAHE_TAGE = 7;

/** Ganze Tage von `von` bis `bis` (beide „JJJJ-MM-TT“); negativ = schon vorbei */
export function tageBis(von: string, bis: string): number {
  const t = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((t(bis) - t(von)) / 86_400_000);
}

/** „vorbei“, „heute“, „morgen“, „in 5 Tagen“ */
export function bisText(datum: string, heute: string): string {
  const n = tageBis(heute, datum);
  if (n < 0) return n === -1 ? "gestern vorbei" : `vor ${-n} Tagen vorbei`;
  if (n === 0) return "heute";
  if (n === 1) return "morgen";
  return `in ${n} Tagen`;
}

/** Liegt die Frist im Fenster der Leiste (heute bis heute + 90 Tage)? Überfällige offene Fristen zeigt die Leiste zusätzlich. */
export const imLeistenFenster = (datum: string, heute: string): boolean => datum >= heute && datum <= tageDazu(heute, LEISTE_TAGE);

export const istUeberfaellig = (f: { datum: string; erledigt: boolean }, heute: string): boolean => !f.erledigt && f.datum < heute;

/**
 * Welche Erinnerung ist jetzt fällig? Eine Erinnerung „n Tage vorher“ ist fällig, sobald heute ≥ Frist − n Tage und die
 * Frist noch nicht vorbei ist. Wurde der Tag verpasst (Worker war aus, Frist erst später eingetragen), kommt sie am
 * nächsten Lauf nach. Damit nie zwei Meldungen gleichzeitig kommen, wird bei mehreren fälligen nur die mit den
 * wenigsten Tagen gesendet; die übrigen gelten als erledigt (`markieren`). Schon Gesendetes kommt nie wieder.
 * Erledigte Fristen erinnern nicht.
 */
export function faelligeErinnerung(
  frist: { datum: string; erinnernTage: readonly number[]; erledigt: boolean },
  heute: string,
  gesendet: readonly number[],
): { senden: number | null; markieren: number[] } {
  if (frist.erledigt || frist.datum < heute) return { senden: null, markieren: [] };
  const faellig = [...new Set(frist.erinnernTage)].filter((n) => n >= 0 && !gesendet.includes(n) && heute >= tageDazu(frist.datum, -n));
  if (faellig.length === 0) return { senden: null, markieren: [] };
  return { senden: Math.min(...faellig), markieren: faellig.sort((a, b) => b - a) };
}

/** Text der Benachrichtigung, z. B. „Frist in 7 Tagen (Mi 23.12.): Antwort an aws. Programm: aws Preseed“ */
export function erinnerungsText(f: { titel: string; datum: string; zusatz?: string | null }, heute: string): string {
  const n = tageBis(heute, f.datum);
  const wann = n === 0 ? "heute" : n === 1 ? "morgen" : `in ${n} Tagen`;
  const tag = new Date(`${f.datum}T12:00:00Z`);
  const wochentag = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][tag.getUTCDay()];
  const datum = `${wochentag} ${tag.getUTCDate()}.${tag.getUTCMonth() + 1}.`;
  return `Frist ${wann} (${datum}): ${f.titel}${f.zusatz ? ` · ${f.zusatz}` : ""}`;
}

/** Unterlagen-Checkliste: erledigt/gesamt und Anteil in Prozent */
export function fortschritt(unterlagen: readonly { ok: boolean }[]): { ok: number; gesamt: number; prozent: number } {
  const gesamt = unterlagen.length;
  const ok = unterlagen.filter((u) => u.ok).length;
  return { ok, gesamt, prozent: gesamt === 0 ? 0 : Math.round((ok / gesamt) * 100) };
}

const MONATE = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** „Jänner 2027“ für „2027-01-15“ */
export const monatsName = (datum: string): string => `${MONATE[Number(datum.slice(5, 7)) - 1] ?? ""} ${datum.slice(0, 4)}`;

/** Gruppiert nach Monat in Reihenfolge des Datums (für die Fristen-Leiste) */
export function nachMonat<T extends { datum: string }>(fristen: readonly T[]): { name: string; fristen: T[] }[] {
  const sortiert = [...fristen].sort((a, b) => a.datum.localeCompare(b.datum));
  const gruppen: { name: string; fristen: T[] }[] = [];
  for (const f of sortiert) {
    const name = monatsName(f.datum);
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.name === name) letzte.fristen.push(f);
    else gruppen.push({ name, fristen: [f] });
  }
  return gruppen;
}

/** Erinnerungs-Tage aus den zwei Kästchen der Oberfläche (7 Tage / 1 Tag vorher) und zurück */
export const erinnernTageAus = (e7: boolean, e1: boolean): number[] => [...(e7 ? [7] : []), ...(e1 ? [1] : [])];
export const hatErinnerung = (tage: readonly number[], n: number): boolean => tage.includes(n);

/** „2026-12-18“ → „18.12.2026“ */
export const datumDe = (iso: string): string => iso.split("-").reverse().join(".");

/** Kurz mit Wochentag: „Fr 18.12.“ */
export function datumMitTag(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
}

/** Der Satz unter der Überschrift: was gerade wichtig ist */
export function seitenSatz(naheFristen: number, ueberfaellig: number, offeneAntraege: number): string {
  if (ueberfaellig > 0) return ueberfaellig === 1 ? "1 Frist ist überfällig." : `${ueberfaellig} Fristen sind überfällig.`;
  if (naheFristen > 0) return naheFristen === 1 ? "1 Frist ist in den nächsten 7 Tagen fällig." : `${naheFristen} Fristen sind in den nächsten 7 Tagen fällig.`;
  if (offeneAntraege > 0) return offeneAntraege === 1 ? "1 Antrag ist in Arbeit." : `${offeneAntraege} Anträge sind in Arbeit.`;
  return "Keine Frist in den nächsten 7 Tagen.";
}
