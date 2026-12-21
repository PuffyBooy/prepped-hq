import { tageDazu } from "@/lib/aufgaben-regeln";
import { kalenderwoche, MONAT_NAME, montagVon, tagKurz, tagLang, wienerZeit, wochentag } from "@/lib/kalender-regeln";
import type { Kennzahlen } from "@/lib/social-regeln";
import { euro, prozentText, trendText, zahlText } from "@/lib/zahlen-regeln";

/**
 * Wochenbericht (Etappe 10, docs/SEITEN.md „Wochenbericht“): reine Regeln ohne Datenbank und ohne Netz.
 * Der Bericht entsteht aus einer FESTEN Vorlage (Zahlen und Listen), ohne eingebaute KI (CLAUDE.md). Er enthält nur Summen,
 * Titel von Aufgaben, Posts, Fristen und Änderungen aus dem Team und nie Namen oder Inhalte von Schüler:innen.
 */

export const BERICHT_FUSS = "Automatisch erstellt von Prepped HQ. Keine Inhalte aus privaten Lernseiten, Tutor-Chats oder Uploads.";

// ---------- Zeitplan ----------

export const VERSAND = {
  "mo-0730": { wochentag: 0, uhr: "07:30", name: "Montag 7:30" },
  "mo-0900": { wochentag: 0, uhr: "09:00", name: "Montag 9:00" },
  "fr-1600": { wochentag: 4, uhr: "16:00", name: "Freitag 16:00" },
} as const;
export type VersandArt = keyof typeof VERSAND;
export const VERSAND_ARTEN = ["mo-0730", "mo-0900", "fr-1600"] as const satisfies readonly VersandArt[];
export const VERSAND_STANDARD: VersandArt = "mo-0730";
export const istVersandArt = (x: unknown): x is VersandArt => typeof x === "string" && x in VERSAND;

/**
 * Der letzte Zeitpunkt (Wiener Zeit), zu dem laut Einstellung ein Entwurf fällig war, höchstens 7 Tage zurück.
 * `tag` ist der Wiener Kalendertag dieses Zeitpunkts.
 */
export function letzterTermin(jetzt: Date, heute: string, art: VersandArt): { tag: string; zeit: Date } {
  const v = VERSAND[art];
  for (let i = 0; i <= 7; i++) {
    const tag = tageDazu(heute, -i);
    if (wochentag(tag) !== v.wochentag) continue;
    const zeit = wienerZeit(tag, v.uhr);
    if (zeit.getTime() <= jetzt.getTime()) return { tag, zeit };
  }
  // Rechnerisch nicht erreichbar (innerhalb von 8 Tagen gibt es immer einen früheren Termin); sicherheitshalber der Tag vor einer Woche
  const tag = tageDazu(heute, -7);
  return { tag, zeit: wienerZeit(tag, v.uhr) };
}

export type BerichtFenster = { von: string; bis: string; kw: number; jahr: number };

/** ISO-Kalenderwoche samt Jahr der Woche (der Donnerstag entscheidet, wie bei der KW selbst) */
export function isoWoche(tag: string): { kw: number; jahr: number } {
  return { kw: kalenderwoche(tag), jahr: Number(tageDazu(tag, 3 - wochentag(tag)).slice(0, 4)) };
}

/**
 * Welche Tage deckt der Bericht ab, der zu einem Termin gehört?
 * - Montags: die ganze Woche davor (Montag bis Sonntag).
 * - Freitags: die laufende Woche (Montag bis Freitag).
 */
export function berichtFenster(terminTag: string, art: VersandArt): BerichtFenster {
  const von = VERSAND[art].wochentag === 0 ? montagVon(tageDazu(terminTag, -1)) : montagVon(terminTag);
  const bis = VERSAND[art].wochentag === 0 ? tageDazu(terminTag, -1) : terminTag;
  return { von, bis, ...isoWoche(von) };
}

/** Zeitpunkte [von, bis) in Wiener Zeit für Abfragen */
export const fensterZeiten = (f: Pick<BerichtFenster, "von" | "bis">): { von: Date; bis: Date } => ({ von: wienerZeit(f.von, "00:00"), bis: wienerZeit(tageDazu(f.bis, 1), "00:00") });

/** „14.–20. Dezember 2026“ bzw. „28. Dezember – 3. Jänner 2027“ */
export function zeitraumText(von: string, bis: string): string {
  const [j1, m1, t1] = von.split("-").map(Number) as [number, number, number];
  const [j2, m2, t2] = bis.split("-").map(Number) as [number, number, number];
  if (j1 === j2 && m1 === m2) return `${t1}.–${t2}. ${MONAT_NAME[m2 - 1]} ${j2}`;
  return `${t1}. ${MONAT_NAME[m1 - 1]}${j1 === j2 ? "" : ` ${j1}`} – ${t2}. ${MONAT_NAME[m2 - 1]} ${j2}`;
}

export const berichtTitel = (f: BerichtFenster): string => `KW ${f.kw} · ${zeitraumText(f.von, f.bis)}`;

// ---------- Daten (Summen und Listen aus HQ und Prepped) ----------

export type BerichtZahlenQuelle = {
  stand: string;
  beispiel: boolean;
  veraltet: boolean;
  neueKonten: number;
  kontenGesamt: number;
  aktivWoche: number;
  northStar: number;
  northStarVorwoche: number | null;
  lernseiten: number;
  kiKosten: number;
  kiJeAktiv: number | null;
  fehlerrate: number | null;
  offeneSchulAnfragen: number;
};

export type BerichtDaten = {
  version: 1;
  von: string;
  bis: string;
  /** null = Prepped nicht verbunden oder nicht erreichbar (dann steht der Grund in `zahlenHinweis`) */
  zahlen: BerichtZahlenQuelle | null;
  zahlenHinweis: string | null;
  aufgaben: { erledigt: number; neu: number; offen: number; ueberfaellig: number; imReview: number; erledigtListe: { nummer: number; titel: string }[] };
  social: { veroeffentlicht: { titel: string; kanaele: string[] }[]; kennzahlen: Kennzahlen; geplantNaechste7: number; wartetAufFreigabe: number; entwuerfe: number };
  postfach: { offen: number; wartet: number; ohneZustaendige: number; neu: number; erledigt: number };
  fristen: { ueberfaellig: number; naechste: { titel: string; datum: string; zustaendig: string | null }[] };
  releases: { gesamt: number; fuerNutzer: number; liste: { text: string; bereich: string }[] };
};

export const ABSCHNITTE = ["zahlen", "aufgaben", "social", "postfach", "fristen", "releases"] as const;
export type AbschnittId = (typeof ABSCHNITTE)[number];
export const ABSCHNITT_NAME: Record<AbschnittId, string> = { zahlen: "Zahlen", aufgaben: "Aufgaben", social: "Social Media", postfach: "Postfach", fristen: "Fristen", releases: "Releases" };
export const istAbschnitt = (x: unknown): x is AbschnittId => typeof x === "string" && (ABSCHNITTE as readonly string[]).includes(x);

export type Zeile = { art: "zahl"; name: string; wert: string; zusatz?: string } | { art: "punkt"; text: string } | { art: "hinweis"; text: string };
export type Abschnitt = { id: AbschnittId; titel: string; zeilen: Zeile[] };

const z = (name: string, wert: string, zusatz?: string): Zeile => ({ art: "zahl", name, wert, ...(zusatz ? { zusatz } : {}) });
const p = (text: string): Zeile => ({ art: "punkt", text });
const h = (text: string): Zeile => ({ art: "hinweis", text });
const mehrzahl = (n: number, eins: string, viele: string) => `${zahlText(n)} ${n === 1 ? eins : viele}`;
const MAX_LISTE = 8;

/** Trend der Nordstern-Zahl zur Vorwoche (null, wenn es keine Vorwoche gibt) */
const nordsternTrend = (wert: number, vor: number | null): number | null => (vor && vor > 0 ? (wert - vor) / vor : null);

/** Die Abschnitte des Berichts, rein aus den Daten (feste Vorlage) */
export function berichtAbschnitte(d: BerichtDaten): Abschnitt[] {
  const r: Abschnitt[] = [];

  const zq = d.zahlen;
  const zahlen: Zeile[] = [];
  if (zq) {
    zahlen.push(z("Neue Konten (7 Tage)", zahlText(zq.neueKonten)), z("Konten gesamt", zahlText(zq.kontenGesamt)), z("Aktiv in 7 Tagen", zahlText(zq.aktivWoche)));
    const trend = nordsternTrend(zq.northStar, zq.northStarVorwoche);
    zahlen.push(z("North Star (aktive Lerner:innen)", zahlText(zq.northStar), trend === null ? undefined : `${trendText(trend)} zur Vorwoche`));
    zahlen.push(z("Lernseiten gebaut", zahlText(zq.lernseiten)), z("KI-Kosten", euro(zq.kiKosten), zq.kiJeAktiv === null ? undefined : `${euro(zq.kiJeAktiv)} je aktivem Konto`));
    if (zq.fehlerrate !== null) zahlen.push(z("Fehlerrate", prozentText(zq.fehlerrate, 1)));
    zahlen.push(z("Offene Schul-Anfragen", zahlText(zq.offeneSchulAnfragen)));
    if (zq.beispiel) zahlen.push(h("Das sind Beispieldaten, Prepped ist nicht verbunden."));
    else if (zq.veraltet) zahlen.push(h("Prepped war nicht erreichbar, die Zahlen sind der letzte gespeicherte Stand."));
  } else {
    zahlen.push(h(d.zahlenHinweis ?? "Prepped ist nicht verbunden, darum gibt es hier keine Zahlen."));
  }
  r.push({ id: "zahlen", titel: ABSCHNITT_NAME.zahlen, zeilen: zahlen });

  const a = d.aufgaben;
  r.push({
    id: "aufgaben", titel: ABSCHNITT_NAME.aufgaben,
    zeilen: [
      z("Erledigt", zahlText(a.erledigt)), z("Neu angelegt", zahlText(a.neu)), z("Offen gesamt", zahlText(a.offen)),
      z("Überfällig", zahlText(a.ueberfaellig)), z("Im Review", zahlText(a.imReview)),
      ...a.erledigtListe.slice(0, MAX_LISTE).map((e) => p(`PRE-${e.nummer} ${e.titel}`)),
      ...(a.erledigt > Math.min(a.erledigtListe.length, MAX_LISTE) ? [h(`… und ${zahlText(a.erledigt - Math.min(a.erledigtListe.length, MAX_LISTE))} weitere.`)] : []),
    ],
  });

  const s = d.social;
  const sk = s.kennzahlen;
  r.push({
    id: "social", titel: ABSCHNITT_NAME.social,
    zeilen: [
      z("Veröffentlicht", zahlText(s.veroeffentlicht.length)), z("Reichweite (Summe)", zahlText(sk.reichweite)), z("Saves und Shares", `${zahlText(sk.saves)} und ${zahlText(sk.shares)}`),
      z("Klicks und Registrierungen", `${zahlText(sk.klicks)} und ${zahlText(sk.registrierungen)}`),
      z("Geplant (nächste 7 Tage)", zahlText(s.geplantNaechste7)), z("Warten auf Freigabe", zahlText(s.wartetAufFreigabe)), z("Entwürfe", zahlText(s.entwuerfe)),
      ...s.veroeffentlicht.slice(0, MAX_LISTE).map((x) => p(`${x.titel}${x.kanaele.length ? ` (${x.kanaele.join(", ")})` : ""}`)),
    ],
  });

  const pf = d.postfach;
  r.push({
    id: "postfach", titel: ABSCHNITT_NAME.postfach,
    zeilen: [z("Offen", zahlText(pf.offen)), z("Warten auf Antwort", zahlText(pf.wartet)), z("Ohne Zuständige:n", zahlText(pf.ohneZustaendige)), z("Neu diese Woche", zahlText(pf.neu)), z("Erledigt diese Woche", zahlText(pf.erledigt))],
  });

  const f = d.fristen;
  r.push({
    id: "fristen", titel: ABSCHNITT_NAME.fristen,
    zeilen: [
      z("Überfällig", zahlText(f.ueberfaellig)),
      ...(f.naechste.length === 0 ? [h("In den nächsten 14 Tagen ist keine Frist offen.")] : f.naechste.slice(0, MAX_LISTE).map((x) => p(`${tagKurz(x.datum)} ${x.titel}${x.zustaendig ? ` (${x.zustaendig})` : ""}`))),
    ],
  });

  const rl = d.releases;
  r.push({
    id: "releases", titel: ABSCHNITT_NAME.releases,
    zeilen: rl.gesamt === 0 ? [h("Diese Woche ist nichts live gegangen oder GitHub ist nicht verbunden.")] : [
      z("Live gegangen", zahlText(rl.gesamt), `${zahlText(rl.fuerNutzer)} für Nutzer:innen sichtbar`),
      ...rl.liste.slice(0, MAX_LISTE).map((x) => p(`${x.text} (${x.bereich})`)),
    ],
  });
  return r;
}

/** Drei bis vier feste Sätze mit den wichtigsten Zahlen (keine KI, nur Einsetzen in eine Vorlage) */
export function berichtKurzfassung(d: BerichtDaten): string[] {
  const k: string[] = [];
  if (d.zahlen) {
    k.push(`${mehrzahl(d.zahlen.neueKonten, "neues Konto", "neue Konten")} in 7 Tagen, ${mehrzahl(d.zahlen.aktivWoche, "aktives Konto", "aktive Konten")}; KI-Kosten ${euro(d.zahlen.kiKosten)}.`);
  } else {
    k.push("Zu den Zahlen aus Prepped gibt es diese Woche nichts, Prepped ist nicht verbunden.");
  }
  const a = d.aufgaben;
  k.push(`${mehrzahl(a.erledigt, "Aufgabe", "Aufgaben")} erledigt, ${zahlText(a.offen)} offen${a.ueberfaellig > 0 ? `, davon ${zahlText(a.ueberfaellig)} überfällig` : ""}.`);
  const s = d.social;
  k.push(`${mehrzahl(s.veroeffentlicht.length, "Post", "Posts")} veröffentlicht, ${zahlText(s.wartetAufFreigabe)} ${s.wartetAufFreigabe === 1 ? "wartet" : "warten"} auf Freigabe.`);
  const pf = d.postfach;
  k.push(`${mehrzahl(pf.offen, "offene Mail", "offene Mails")} im Postfach${pf.ohneZustaendige > 0 ? `, ${zahlText(pf.ohneZustaendige)} ohne Zuständige:n` : ""}.`);
  const naechste = d.fristen.naechste[0];
  if (naechste) k.push(`Nächste Frist: ${naechste.titel} am ${tagLang(naechste.datum)}.`);
  return k;
}

/** Der Bericht als Markdown (Anzeige beim Kopieren, Mail und Archiv); ausgeblendete Abschnitte fehlen */
export function berichtMarkdown(titel: string, d: BerichtDaten, ausgeblendet: readonly string[], kommentar: string): string {
  const teile: string[] = [`# Wochenbericht ${titel}`, ""];
  const k = kommentar.trim();
  if (k) teile.push("## Kommentar", "", k, "");
  teile.push("## Kurzfassung", "", ...berichtKurzfassung(d).map((x) => `- ${x}`), "");
  for (const a of berichtAbschnitte(d)) {
    if (ausgeblendet.includes(a.id)) continue;
    teile.push(`## ${a.titel}`, "");
    for (const zeile of a.zeilen) {
      if (zeile.art === "zahl") teile.push(`- ${zeile.name}: ${zeile.wert}${zeile.zusatz ? ` (${zeile.zusatz})` : ""}`);
      else if (zeile.art === "punkt") teile.push(`  - ${zeile.text}`);
      else teile.push(`${zeile.text}`);
    }
    teile.push("");
  }
  teile.push("---", BERICHT_FUSS);
  return teile.join("\n");
}

/** Die Nachricht für #general: Kurzfassung und Link, nie der ganze Bericht */
export function berichtChatText(titel: string, d: BerichtDaten, link: string | null, kommentar: string): string {
  const zeilen = [`Wochenbericht ${titel}`, ...berichtKurzfassung(d).map((x) => `- ${x}`)];
  const k = kommentar.trim();
  if (k) zeilen.push("", k.length > 400 ? `${k.slice(0, 399).trimEnd()}…` : k);
  if (link) zeilen.push("", `Ganzer Bericht: ${link}`);
  return zeilen.join("\n");
}

/** Der Satz unter der Überschrift der Seite */
export function berichtSatz(status: "entwurf" | "geprueft" | "gesendet" | null, titel: string | null): string {
  if (!status || !titel) return "Noch kein Bericht. Der Entwurf entsteht automatisch zur eingestellten Zeit.";
  if (status === "gesendet") return `${titel.split(" · ")[0]} ist gesendet.`;
  if (status === "geprueft") return `${titel.split(" · ")[0]} ist geprüft und wartet aufs Senden.`;
  return `${titel.split(" · ")[0]} liegt als Entwurf bereit. Prüfe ihn, dann sendest du ihn ans Team.`;
}

/** Der eine Satz der Heute-Karte „Wochenbericht“; null (= Karte bleibt weg), wenn nichts ansteht */
export function berichtHeuteSatz(status: "entwurf" | "geprueft" | "gesendet", kw: number): string | null {
  if (status === "entwurf") return `Der Bericht für KW ${kw} liegt als Entwurf bereit.`;
  if (status === "geprueft") return `Der Bericht für KW ${kw} ist geprüft und kann gesendet werden.`;
  return null;
}
