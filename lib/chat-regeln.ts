import { datumKurz } from "@/lib/datum";
import { vereinfachen } from "@/lib/suche-regeln";

/**
 * Reine Regeln für den Chat (ohne Datenbank, gut testbar). Entschieden wird am Server in lib/chat/*, das diese Regeln
 * benutzt. Hier stehen: Grenzen, Namen, Erwähnungen (@), wer eine Benachrichtigung bekommt, Suchanfrage, Dateinamen,
 * Anzeige-Hilfen. Die Eingabe-Prüfungen (zod) stehen in lib/chat-schemas.ts.
 */

/** Reaktionen sind kurze Texte, keine Emojis (CLAUDE.md: keine Emojis; der Entwurf zeigt „+1“ und „ha“) */
export const REAKTIONEN = ["+1", "ok", "danke", "ha"] as const;
export type Reaktion = (typeof REAKTIONEN)[number];
export const istReaktion = (wert: unknown): wert is Reaktion => typeof wert === "string" && (REAKTIONEN as readonly string[]).includes(wert);

export const MAX_TEXT = 4000;
export const MAX_ANHAENGE = 10;
/** 50 MB je Datei (docs/ARCHITEKTUR.md, Abschnitt „Dateien“) */
export const MAX_DATEI_BYTES = 50 * 1024 * 1024;
/** So viele hochgeladene, aber noch nicht gesendete Dateien darf eine Person gleichzeitig haben */
export const MAX_OFFENE_UPLOADS = 30;

export type Meldungen = "alle" | "erwaehnungen" | "stumm";
export const MELDUNGEN: readonly Meldungen[] = ["alle", "erwaehnungen", "stumm"];
export const istMeldungen = (wert: unknown): wert is Meldungen => typeof wert === "string" && (MELDUNGEN as readonly string[]).includes(wert);

/** Standard-Kanäle aus entwurf/BRIEF.md (alle öffentlich) */
export const STANDARD_KANAELE: readonly { schluessel: string; beschreibung: string }[] = [
  { schluessel: "general", beschreibung: "Alles, was alle angeht" },
  { schluessel: "announcements", beschreibung: "Nur wichtige Ankündigungen" },
  { schluessel: "product", beschreibung: "Was Prepped als Nächstes kann" },
  { schluessel: "development", beschreibung: "Technik, Deploys, Architektur" },
  { schluessel: "bugs", beschreibung: "Fehler melden und verfolgen" },
  { schluessel: "design", beschreibung: "Marke, Grafiken, Vorlagen" },
  { schluessel: "social", beschreibung: "Instagram, TikTok, LinkedIn, YouTube Shorts" },
  { schluessel: "marketing", beschreibung: "Launch Jänner, Landingpage, Kampagnen" },
  { schluessel: "support", beschreibung: "Anfragen aus support@ und schulen@" },
  { schluessel: "ideas", beschreibung: "Ideen sammeln, ohne Druck" },
  { schluessel: "releases", beschreibung: "Was live gegangen ist" },
  { schluessel: "growth", beschreibung: "Registrierungen, Kanäle, Experimente" },
];

/** In diese Kanäle kommt jede neue (nicht externe) Person automatisch */
export const START_KANAELE = ["general", "announcements"] as const;

/** „#Mein Kanal“ → „mein-kanal“; nur a–z, Ziffern und Bindestrich, 2 bis 40 Zeichen */
export function kanalNameBereinigen(roh: string): { ok: true; name: string } | { ok: false; fehler: string } {
  const name = vereinfachen(roh).replace(/^#+/, "").replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (name.length < 2) return { ok: false, fehler: "Der Name braucht mindestens 2 Zeichen (Buchstaben oder Ziffern)." };
  if (name.length > 40) return { ok: false, fehler: "Der Name darf höchstens 40 Zeichen haben." };
  return { ok: true, name };
}

/** Vorname für „@Vorname“ und für Anzeigen: erstes Wort des Namens */
export const vornameVon = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** Alle „@Vorname“ im Text (vereinfacht verglichen). Eine Adresse wie support@prepped.at zählt nicht. */
export function erwaehnteVornamen(text: string): string[] {
  const treffer = text.matchAll(/(?<![\p{L}\p{N}_@.])@([\p{L}][\p{L}\p{N}-]*)/gu);
  return [...new Set([...treffer].map((t) => vereinfachen(t[1] ?? "")))];
}

/** Die Mitglieder, deren Vorname im Text mit @ vorkommt (bei gleichem Vornamen alle) */
export function erwaehnteMitglieder<T extends { name: string }>(text: string, mitglieder: readonly T[]): T[] {
  const namen = new Set(erwaehnteVornamen(text));
  if (namen.size === 0) return [];
  return mitglieder.filter((m) => namen.has(vereinfachen(vornameVon(m.name))));
}

export type EmpfaengerMitglied = { id: string; name: string; meldungen: string };
export type MeldungsArt = "erwaehnung" | "antwort" | "nachricht";
const RANG: Record<MeldungsArt, number> = { nachricht: 0, antwort: 1, erwaehnung: 2 };

/**
 * Wer bekommt für eine neue Nachricht eine Benachrichtigung, und warum? Je Person höchstens eine (die wichtigste Art).
 * - Erwähnung (@Vorname): immer, außer bei „stumm“.
 * - Antwort im Thread: wer die Ausgangs-Nachricht oder eine frühere Antwort geschrieben hat.
 * - Direktnachricht: alle anderen; Kanal: nur bei „alle Nachrichten“ (Standard ist „nur Erwähnungen“).
 * - Wer „stumm“ gestellt hat, bekommt nichts. Wer schreibt, bekommt nie etwas.
 */
export function empfaengerBestimmen(p: {
  art: "kanal" | "dm";
  text: string;
  autorId: string;
  mitglieder: readonly EmpfaengerMitglied[];
  elternAutorId?: string | null;
  threadTeilnehmer?: readonly string[];
}): Map<string, MeldungsArt> {
  const ergebnis = new Map<string, MeldungsArt>();
  const setze = (id: string, art: MeldungsArt) => {
    const alt = ergebnis.get(id);
    if (!alt || RANG[art] > RANG[alt]) ergebnis.set(id, art);
  };
  const erwaehnt = new Set(erwaehnteMitglieder(p.text, p.mitglieder).map((m) => m.id));
  const antwortFuer = new Set([...(p.elternAutorId ? [p.elternAutorId] : []), ...(p.threadTeilnehmer ?? [])]);
  for (const m of p.mitglieder) {
    if (m.id === p.autorId || m.meldungen === "stumm") continue;
    if (erwaehnt.has(m.id)) setze(m.id, "erwaehnung");
    if (antwortFuer.has(m.id)) setze(m.id, "antwort");
    if (p.art === "dm" || m.meldungen === "alle") setze(m.id, "nachricht");
  }
  return ergebnis;
}

/** Suchanfrage für Postgres (to_tsquery, german): nur Wörter, jedes als Wortanfang. null = nichts Brauchbares eingegeben */
export function tsqueryAus(eingabe: string): string | null {
  const woerter = (eingabe.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 6);
  return woerter.length === 0 ? null : woerter.map((w) => `${w}:*`).join(" & ");
}

/** Kurze Vorschau für Listen und Benachrichtigungen */
export function vorschau(text: string, laenge = 90): string {
  const eng = text.replace(/\s+/g, " ").trim();
  return eng.length <= laenge ? eng : `${eng.slice(0, laenge - 1).trimEnd()}…`;
}

/** Titel einer Direktnachricht aus den Namen der anderen: „Jonas, Mia“ */
export const dmTitel = (namen: readonly string[]): string =>
  namen.map(vornameVon).sort((a, b) => a.localeCompare(b, "de")).join(", ") || "Nur du";

const tagFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });
export const tagSchluessel = (wert: Date | string | number): string => tagFormat.format(new Date(wert));

/** Tagestrenner im Verlauf: „Heute“, „Gestern“ oder „16.12.2026“ (Wiener Zeit) */
export function tagLabel(wert: Date | string | number, jetzt: Date = new Date()): string {
  const tag = tagSchluessel(wert);
  const heute = tagSchluessel(jetzt);
  if (tag === heute) return "Heute";
  const gestern = tagSchluessel(new Date(new Date(`${heute}T12:00:00Z`).getTime() - 24 * 60 * 60 * 1000));
  return tag === gestern ? "Gestern" : datumKurz(wert);
}

/** „1,2 MB“, „340 KB“ */
export function groesseText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("de-AT", { maximumFractionDigits: 1 })} MB`;
}

/**
 * Dateien, die der Browser selbst anzeigen darf (Vorschau). Alles andere wird nur heruntergeladen, damit hochgeladene
 * Seiten (HTML, SVG) nie im HQ laufen können (Schutz vor Skript-Einschleusung).
 */
const BILD_TYPEN = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;
export const istBild = (mime: string): boolean => (BILD_TYPEN as readonly string[]).includes(mime);

/** Dateiname für die Anzeige: ohne Pfad und Steuerzeichen, höchstens 120 Zeichen (Endung bleibt) */
export function dateinameBereinigen(roh: string): string {
  const name = (roh.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim();
  if (!name || /^\.+$/.test(name)) return "datei";
  if (name.length <= 120) return name;
  const punkt = name.lastIndexOf(".");
  const endung = punkt > 0 && name.length - punkt <= 12 ? name.slice(punkt) : "";
  return name.slice(0, 120 - endung.length) + endung;
}

/** Ist das ein Pfad im Datenordner, der zu einer erwarteten Form passt (chat|social|marke/JJJJ/MM/<zufall>)? Schutz gegen „../“ */
export const istSichererDateipfad = (pfad: string): boolean => /^(chat|social|marke)\/\d{4}\/\d{2}\/[a-f0-9]{32}$/.test(pfad);


export type TextTeil = { art: "text"; text: string } | { art: "erwaehnung"; text: string; ich: boolean } | { art: "link"; text: string; href: string };

/**
 * Teilt eine Nachricht in Text, @Erwähnungen und Links. Gerendert wird später mit normalen React-Elementen (nie als HTML),
 * darum ist der Text selbst unschädlich. Links: nur http und https; „javascript:“ und ähnliches wird nie zum Link.
 * `meinVorname` markiert die Erwähnungen der eigenen Person (die Anzeige hebt sie hervor).
 */
export function textTeile(text: string, meinVorname: string, bekannteVornamen: readonly string[]): TextTeil[] {
  const ich = vereinfachen(meinVorname);
  const bekannt = new Set(bekannteVornamen.map((v) => vereinfachen(v)));
  const teile: TextTeil[] = [];
  const muster = /(https?:\/\/[^\s<>"']+)|((?<![\p{L}\p{N}_@.])@[\p{L}][\p{L}\p{N}-]*)/gu;
  let letzter = 0;
  for (const t of text.matchAll(muster)) {
    const start = t[0] === undefined ? 0 : (t.index ?? 0);
    if (start > letzter) teile.push({ art: "text", text: text.slice(letzter, start) });
    let treffer = t[0];
    if (t[1]) {
      // Satzzeichen am Ende gehören nicht zum Link
      const ende = /[.,;:!?)\]]+$/.exec(treffer)?.[0] ?? "";
      const link = treffer.slice(0, treffer.length - ende.length);
      treffer = link;
      teile.push({ art: "link", text: link, href: link });
      if (ende) teile.push({ art: "text", text: ende });
    } else {
      const name = vereinfachen(treffer.slice(1));
      if (bekannt.has(name)) teile.push({ art: "erwaehnung", text: treffer, ich: name === ich });
      else teile.push({ art: "text", text: treffer });
    }
    letzter = start + t[0].length;
  }
  if (letzter < text.length) teile.push({ art: "text", text: text.slice(letzter) });
  return teile;
}

