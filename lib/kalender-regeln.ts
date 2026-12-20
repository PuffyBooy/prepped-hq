import { tageDazu } from "@/lib/aufgaben-regeln";

/**
 * Reine Regeln für den Kalender (ohne Datenbank, gut testbar): Ebenen, Wiederholung, Wiener Zeit, Feiertage, Alex' Schulzeit,
 * Überschneidungen und die Darstellung in Woche, Monat und Jahr. Alle Tage sind Wiener Kalendertage („2026-12-16“).
 * Entschieden wird am Server in lib/kalender/*, das diese Regeln benutzt.
 */

export const ZONE = "Europe/Vienna";

// ---------- Ebenen ----------

export const EBENEN = ["team", "meine", "deadline", "release", "social", "marketing", "abwesenheit", "google"] as const;
export type Ebene = (typeof EBENEN)[number];
export const istEbene = (w: unknown): w is Ebene => typeof w === "string" && (EBENEN as readonly string[]).includes(w);

/** Ebenen, die man für einen eigenen Termin wählen kann (Google-Termine kommen nur aus Google) */
export const TERMIN_EBENEN = ["team", "meine", "deadline", "release", "social", "marketing", "abwesenheit"] as const;

export const EBENE_NAME: Record<Ebene, string> = {
  team: "Team-Termine", meine: "Meine", deadline: "Deadlines", release: "Releases", social: "Social-Posts",
  marketing: "Marketing", abwesenheit: "Abwesenheiten", google: "Google Kalender",
};
export const EBENE_INFO: Partial<Record<Ebene, string>> = {
  meine: "nur für dich und die Eingeladenen", deadline: "aus Aufgaben und Fristen", abwesenheit: "Urlaub, Schule", google: "extern, nur „beschäftigt“",
};

export const WIEDERHOLUNG = ["keine", "woche", "monat"] as const;
export type Wiederholung = (typeof WIEDERHOLUNG)[number];
export const WIEDERHOLUNG_NAME: Record<Wiederholung, string> = { keine: "keine", woche: "wöchentlich", monat: "monatlich" };

export const ERINNERUNGEN = [0, 10, 60, 1440] as const;
export const ERINNERUNG_NAME: Record<number, string> = { 0: "keine", 10: "10 Min vorher", 60: "1 Std vorher", 1440: "1 Tag vorher" };

export const MAX_TITEL = 160;
export const MAX_NOTIZ = 5000;
export const MAX_TEILNEHMER = 30;
/** Größter abfragbarer Zeitraum in Tagen (ein Jahr plus Rand) */
export const MAX_TAGE = 400;
/** Der Google-Abgleich liest rückwärts und vorwärts nur dieses Fenster */
export const SYNC_TAGE_ZURUECK = 30;
export const SYNC_TAGE_VOR = 400;
/** Der Worker gleicht alle 4 Minuten ab: höchstens 5 Minuten Verzögerung (docs/PLAN.md) */
export const SYNC_ALLE_MS = 4 * 60_000;

export const GOOGLE_BESCHAEFTIGT = "Beschäftigt";

// ---------- Wiener Zeit ----------

const teileFormat = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function teile(d: Date) {
  const t = Object.fromEntries(teileFormat.formatToParts(d).map((p) => [p.type, p.value]));
  return { jahr: Number(t.year), monat: Number(t.month), tag: Number(t.day), std: Number(t.hour), min: Number(t.minute), sek: Number(t.second) };
}

/** Wiener Versatz zu UTC in Minuten zu diesem Zeitpunkt (60 im Winter, 120 im Sommer) */
function versatzMin(d: Date): number {
  const t = teile(d);
  return Math.round((Date.UTC(t.jahr, t.monat - 1, t.tag, t.std, t.min, t.sek) - Math.floor(d.getTime() / 1000) * 1000) / 60_000);
}

/** Der Zeitpunkt, an dem es in Wien am `tag` genau `uhr` („18:00“) ist (auch rund um die Zeitumstellung richtig) */
export function wienerZeit(tag: string, uhr = "00:00"): Date {
  const [j, m, t] = tag.split("-").map(Number) as [number, number, number];
  const [h, mi] = uhr.split(":").map(Number) as [number, number];
  const utc = Date.UTC(j, m - 1, t, h, mi);
  let ergebnis = utc - versatzMin(new Date(utc)) * 60_000;
  const nochmal = utc - versatzMin(new Date(ergebnis)) * 60_000;
  if (nochmal !== ergebnis) ergebnis = nochmal;
  return new Date(ergebnis);
}

/** Wiener Kalendertag eines Zeitpunkts */
export function tagVon(d: Date): string {
  const t = teile(d);
  return `${String(t.jahr).padStart(4, "0")}-${String(t.monat).padStart(2, "0")}-${String(t.tag).padStart(2, "0")}`;
}

/** „18:00“ (Wiener Zeit) */
export function uhrVon(d: Date): string {
  const t = teile(d);
  return `${String(t.std).padStart(2, "0")}:${String(t.min).padStart(2, "0")}`;
}

export const minuten = (uhr: string): number => {
  const [h, m] = uhr.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

const tagDatum = (tag: string) => new Date(`${tag}T00:00:00Z`);

/** 0 = Montag … 6 = Sonntag */
export function wochentag(tag: string): number {
  return (tagDatum(tag).getUTCDay() + 6) % 7;
}

/** Ganze Tage von `von` bis `bis` (negativ, wenn `bis` früher liegt) */
export const tageZwischen = (von: string, bis: string): number => Math.round((tagDatum(bis).getTime() - tagDatum(von).getTime()) / 86_400_000);

export const montagVon = (tag: string): string => tageDazu(tag, -wochentag(tag));

/** ISO-Kalenderwoche („KW 51“ = 51) */
export function kalenderwoche(tag: string): number {
  const donnerstag = tagDatum(tageDazu(tag, 3 - wochentag(tag)));
  const jahrAnfang = Date.UTC(donnerstag.getUTCFullYear(), 0, 1);
  return Math.floor((donnerstag.getTime() - jahrAnfang) / 86_400_000 / 7) + 1;
}

export const WOCHENTAG_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;
export const WOCHENTAG_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
export const MONAT_NAME = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"] as const;

/** „16.12.“ */
export const tagKurz = (tag: string): string => `${tag.slice(8, 10).replace(/^0/, "")}.${tag.slice(5, 7).replace(/^0/, "")}.`;
/** „16.12.2026“ */
export const tagLang = (tag: string): string => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.${tag.slice(0, 4)}`;
/** „Mi, 16.12.2026“ */
export const tagMitWochentag = (tag: string): string => `${WOCHENTAG_KURZ[wochentag(tag)]}, ${tagLang(tag)}`;

export function monatTitel(jahr: number, monat: number): string {
  return `${MONAT_NAME[monat - 1]} ${jahr}`;
}

/** Die 7 Tage der Woche, die `tag` enthält (Montag bis Sonntag) */
export const wochenTage = (tag: string): string[] => Array.from({ length: 7 }, (_, i) => tageDazu(montagVon(tag), i));

/** Alle Tage im Raster eines Monats (volle Wochen von Montag bis Sonntag, 5 oder 6 Zeilen) */
export function monatsRaster(jahr: number, monat: number): string[] {
  const erster = `${String(jahr).padStart(4, "0")}-${String(monat).padStart(2, "0")}-01`;
  const letzter = tageDazu(`${monat === 12 ? jahr + 1 : jahr}-${String(monat === 12 ? 1 : monat + 1).padStart(2, "0")}-01`, -1);
  const von = montagVon(erster);
  const bis = tageDazu(montagVon(letzter), 6);
  return Array.from({ length: tageZwischen(von, bis) + 1 }, (_, i) => tageDazu(von, i));
}

/** Gehört `tag` zum Monat (Jahr, Monat)? */
export const imMonat = (tag: string, jahr: number, monat: number): boolean => Number(tag.slice(0, 4)) === jahr && Number(tag.slice(5, 7)) === monat;

// ---------- Feiertage (Österreich) ----------

/** Ostersonntag nach Gauß (gregorianisch) */
function ostersonntag(jahr: number): string {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return `${jahr}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
}

/** Name des gesetzlichen Feiertags oder `null` */
export function feiertag(tag: string): string | null {
  const jahr = Number(tag.slice(0, 4));
  const fest: Record<string, string> = {
    "01-01": "Neujahr", "01-06": "Heilige Drei Könige", "05-01": "Staatsfeiertag", "08-15": "Mariä Himmelfahrt", "10-26": "Nationalfeiertag",
    "11-01": "Allerheiligen", "12-08": "Mariä Empfängnis", "12-25": "Christtag", "12-26": "Stefanitag",
  };
  if (fest[tag.slice(5)]) return fest[tag.slice(5)] ?? null;
  const ostern = ostersonntag(jahr);
  const beweglich: [number, string][] = [[1, "Ostermontag"], [39, "Christi Himmelfahrt"], [50, "Pfingstmontag"], [60, "Fronleichnam"]];
  for (const [tage, name] of beweglich) if (tageDazu(ostern, tage) === tag) return name;
  return null;
}

// ---------- Schulzeit ----------

/** Alex' Schulzeit: Montag bis Freitag bis 17:00 (docs/SEITEN.md), nicht an gesetzlichen Feiertagen */
export const SCHULE_BIS = "17:00";
export const istSchultag = (tag: string): boolean => wochentag(tag) <= 4 && feiertag(tag) === null;

/**
 * Überschneidet sich ein Termin mit der Schulzeit? Ganztägige Termine zählen nicht (Deadlines, Urlaub). Bei Terminen über
 * mehrere Tage zählt jeder Tag für sich: Auf einem Schultag liegt alles vor 17:00 in der Schulzeit.
 */
export function ueberschneidetSchule(start: Date, ende: Date, ganztag: boolean): boolean {
  if (ganztag) return false;
  const letzterTag = tagVon(new Date(Math.max(start.getTime(), ende.getTime() - 1)));
  for (let tag = tagVon(start); tag <= letzterTag; tag = tageDazu(tag, 1)) {
    if (!istSchultag(tag)) continue;
    const von = wienerZeit(tag, "00:00");
    const bis = wienerZeit(tag, SCHULE_BIS);
    if (start < bis && ende > von) return true;
  }
  return false;
}

// ---------- Wiederholung ----------

export type Zeitraum = { start: Date; ende: Date };
type Vorlage = Zeitraum & { ganztag: boolean; wiederholung: string };

/**
 * Alle Vorkommen eines Termins, die sich mit [von, bis) überschneiden. Wiederholungen behalten die Wiener Uhrzeit (auch
 * über die Zeitumstellung). „monatlich“ = gleicher Tag im Monat; fehlt der Tag (z. B. 31.), fällt der Monat aus.
 */
export function vorkommen(t: Vorlage, von: Date, bis: Date, grenze = 500): Zeitraum[] {
  const treffer = (z: Zeitraum) => z.start < bis && z.ende > von;
  if (t.wiederholung !== "woche" && t.wiederholung !== "monat") return treffer(t) ? [{ start: t.start, ende: t.ende }] : [];

  const startTag = tagVon(t.start);
  const uhr = uhrVon(t.start);
  const dauerMs = t.ende.getTime() - t.start.getTime();
  const ganzeTage = t.ganztag ? Math.max(1, tageZwischen(startTag, tagVon(new Date(t.ende.getTime() - 1))) + 1) : 0;
  const bauen = (tag: string): Zeitraum => {
    const s = wienerZeit(tag, uhr);
    return { start: s, ende: t.ganztag ? wienerZeit(tageDazu(tag, ganzeTage), "00:00") : new Date(s.getTime() + dauerMs) };
  };
  const ergebnis: Zeitraum[] = [];
  const startTagNr = Number(startTag.slice(8, 10));

  if (t.wiederholung === "woche") {
    const ersterTag = Math.floor((von.getTime() - t.start.getTime()) / (7 * 86_400_000));
    for (let n = Math.max(0, ersterTag - 1); ergebnis.length < grenze; n++) {
      const z = bauen(tageDazu(startTag, 7 * n));
      if (z.start >= bis) break;
      if (treffer(z)) ergebnis.push(z);
    }
  } else {
    const j = Number(startTag.slice(0, 4)), m = Number(startTag.slice(5, 7));
    const vonTag = tagVon(von);
    const monateBis = (Number(vonTag.slice(0, 4)) - j) * 12 + Number(vonTag.slice(5, 7)) - m;
    for (let n = Math.max(0, monateBis - 1); ergebnis.length < grenze && n < 20_000; n++) {
      const absolut = m - 1 + n;
      const jahr = j + Math.floor(absolut / 12), monat = (absolut % 12) + 1;
      const tageImMonat = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
      const nominal = wienerZeit(`${String(jahr).padStart(4, "0")}-${String(monat).padStart(2, "0")}-01`, "00:00");
      if (nominal >= bis && n > 0) break;
      if (startTagNr > tageImMonat) continue;
      const z = bauen(`${String(jahr).padStart(4, "0")}-${String(monat).padStart(2, "0")}-${String(startTagNr).padStart(2, "0")}`);
      if (z.start >= bis) break;
      if (treffer(z)) ergebnis.push(z);
    }
  }
  return ergebnis;
}

// ---------- Darstellung ----------

/** Ein Eintrag, wie ihn die Ansichten brauchen (schmaler Auszug aus lib/kalender-typen.ts) */
export type Anzeige = { ganztag: boolean; tagVon: string; tagBis: string; startUhr: string; endeUhr: string; titel: string };

/** Liegt der Eintrag (auch mehrtägig) auf diesem Tag? */
export const liegtAm = (e: Pick<Anzeige, "tagVon" | "tagBis">, tag: string): boolean => e.tagVon <= tag && tag <= e.tagBis;

/** Für die Wochenansicht: Raster von 7:00 bis 22:00 */
export const RASTER_ANFANG = 7;
export const RASTER_ENDE = 22;
export const STUNDE_PX = 44;

/** Lage eines Termins in der Spalte eines Tages (Prozent der Spaltenhöhe in Pixeln); Teile außerhalb des Rasters werden abgeschnitten */
export function blockLage(e: Pick<Anzeige, "tagVon" | "tagBis" | "startUhr" | "endeUhr">, tag: string): { oben: number; hoehe: number } {
  const von = tag === e.tagVon ? minuten(e.startUhr) : 0;
  const bis = tag === e.tagBis ? (minuten(e.endeUhr) === 0 ? 24 * 60 : minuten(e.endeUhr)) : 24 * 60;
  const rasterVon = RASTER_ANFANG * 60, rasterBis = RASTER_ENDE * 60;
  const v = Math.min(Math.max(von, rasterVon), rasterBis);
  const b = Math.min(Math.max(bis, rasterVon), rasterBis);
  return { oben: ((v - rasterVon) / 60) * STUNDE_PX, hoehe: Math.max(((b - v) / 60) * STUNDE_PX, 18) };
}

/**
 * Nebeneinander statt übereinander: Termine, die sich zeitlich überschneiden, teilen sich die Breite des Tages.
 * Gibt zu jedem Index die Spalte und die Zahl der Spalten seiner Gruppe zurück.
 */
export function spaltenAnordnen(liste: { von: number; bis: number }[]): { spalte: number; spalten: number }[] {
  const reihe = liste.map((x, i) => ({ ...x, i })).sort((a, b) => a.von - b.von || a.bis - b.bis);
  const ergebnis = new Array<{ spalte: number; spalten: number }>(liste.length);
  let gruppe: typeof reihe = [];
  let gruppeEnde = -1;
  const abschliessen = () => {
    const n = Math.max(1, ...gruppe.map((g) => (ergebnis[g.i]?.spalte ?? 0) + 1));
    for (const g of gruppe) ergebnis[g.i] = { spalte: ergebnis[g.i]?.spalte ?? 0, spalten: n };
    gruppe = [];
  };
  const belegt: number[] = [];
  for (const e of reihe) {
    if (gruppe.length > 0 && e.von >= gruppeEnde) {
      abschliessen();
      belegt.length = 0;
    }
    let s = belegt.findIndex((ende) => ende <= e.von);
    if (s < 0) s = belegt.length;
    belegt[s] = e.bis;
    ergebnis[e.i] = { spalte: s, spalten: 1 };
    gruppe.push(e);
    gruppeEnde = Math.max(gruppeEnde, e.bis);
  }
  if (gruppe.length > 0) abschliessen();
  return ergebnis;
}

/** Sortierung eines Tages: ganztägig zuerst, dann nach Beginn, dann nach Titel */
export function nachBeginn<T extends Anzeige>(a: T, b: T): number {
  return Number(b.ganztag) - Number(a.ganztag) || a.startUhr.localeCompare(b.startUhr) || a.titel.localeCompare(b.titel, "de");
}

/** „18:00–18:30“ oder „ganztägig“ */
export const zeitText = (e: Pick<Anzeige, "ganztag" | "startUhr" | "endeUhr">): string => (e.ganztag ? "ganztägig" : `${e.startUhr}–${e.endeUhr}`);

/**
 * Der eine Satz unter der Überschrift: was heute noch kommt und die nächste Frist (docs/SEITEN.md, Regel 1).
 * `heuteNoch` sind die Termine von heute, die noch nicht vorbei sind (schon nach Beginn sortiert).
 */
export function seitenSatz(heuteNoch: { startUhr: string; titel: string; ganztag: boolean }[], naechsteFrist: { titel: string; tag: string } | null): string {
  const zeiten = heuteNoch.filter((e) => !e.ganztag);
  const teil1 = zeiten.length === 0
    ? "Heute stehen keine Termine mehr an."
    : `Heute noch: ${zeiten.slice(0, 2).map((e) => `${e.startUhr} ${e.titel}`).join(", ")}${zeiten.length > 2 ? ` und ${zeiten.length - 2} weitere` : ""}.`;
  if (!naechsteFrist) return teil1;
  return `${teil1} Nächste Frist: ${naechsteFrist.titel}, ${WOCHENTAG_KURZ[wochentag(naechsteFrist.tag)]} ${tagKurz(naechsteFrist.tag)}`;
}
