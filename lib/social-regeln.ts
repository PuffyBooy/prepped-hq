/**
 * Reine Regeln für Social Media und Marken-Ordner (ohne Datenbank, gut testbar). Die Rechte am Server stehen in lib/social/zugriff.ts.
 * Wichtigste Regel (CLAUDE.md): Nach außen wird nur nach Bestätigung durch einen Menschen gesendet. Hier: Ein Post geht nur zu Buffer,
 * wenn der Owner genau diese Fassung freigegeben hat (`freigabePruefsumme`). Jede Änderung danach hebt die Freigabe auf.
 */

export const KANAELE = ["instagram", "tiktok", "linkedin", "youtube"] as const;
export type Kanal = (typeof KANAELE)[number];
export const KANAL_NAME: Record<Kanal, string> = { instagram: "Instagram", tiktok: "TikTok", linkedin: "LinkedIn", youtube: "YouTube Shorts" };
export const KANAL_LIMIT: Record<Kanal, number> = { instagram: 2200, tiktok: 4000, linkedin: 3000, youtube: 5000 };
export const istKanal = (x: unknown): x is Kanal => typeof x === "string" && (KANAELE as readonly string[]).includes(x);

export const FORMATE = ["reel", "story", "karussell", "post", "short", "langvideo"] as const;
export type PostFormat = (typeof FORMATE)[number];
export const FORMAT_NAME: Record<PostFormat, string> = { reel: "Reel", story: "Story", karussell: "Karussell", post: "Post", short: "Short", langvideo: "Langvideo (YouTube)" };

export const POST_STATUS = ["entwurf", "zur_freigabe", "freigegeben", "geplant", "veroeffentlicht"] as const;
export type PostStatus = (typeof POST_STATUS)[number];
export const POST_STATUS_NAME: Record<PostStatus, string> = {
  entwurf: "Entwurf", zur_freigabe: "Zur Freigabe", freigegeben: "Freigegeben", geplant: "Geplant in Buffer", veroeffentlicht: "Veröffentlicht",
};
export const istPostStatus = (x: unknown): x is PostStatus => typeof x === "string" && (POST_STATUS as readonly string[]).includes(x);

export const MAX_TITEL = 160;
export const MAX_TEXT = 5000;
export const MAX_HASHTAGS = 300;
export const MAX_KOMMENTAR = 2000;
export const MAX_IDEE = 300;
export const MAX_DATEI_BYTES = 50 * 1024 * 1024;

/** Erlaubte Übergänge zwischen den Status (Freigabe selbst und Buffer-Übergabe laufen über eigene Funktionen, nicht über diese Tabelle) */
const UEBERGAENGE: Record<PostStatus, PostStatus[]> = {
  entwurf: ["zur_freigabe"],
  zur_freigabe: ["entwurf", "freigegeben"],
  freigegeben: ["entwurf", "geplant"],
  geplant: ["entwurf", "veroeffentlicht"],
  veroeffentlicht: [],
};
export const uebergangErlaubt = (von: PostStatus, nach: PostStatus): boolean => UEBERGAENGE[von].includes(nach);

/** Prüft vor „Zur Freigabe schicken“: Was muss ein Post mindestens haben? Gibt eine Liste fehlender Dinge zurück (leer = in Ordnung). */
export const MAX_YOUTUBE_TITEL = 100;

export function freigabeLuecken(i: { titel: string; text: string; geplantFuer: Date | null; kanaele: string[]; format?: string }, jetzt: Date = new Date()): string[] {
  const l: string[] = [];
  if (i.format === "langvideo" && i.kanaele.some((k) => k !== "youtube" && k !== "linkedin")) l.push("Ein Langvideo geht nur auf YouTube (oder LinkedIn). Nimm Instagram und TikTok heraus oder wähle das Format Short oder Reel.");
  if (i.kanaele.includes("youtube") && i.titel.trim().length > MAX_YOUTUBE_TITEL) l.push(`Der Titel ist für YouTube zu lang (höchstens ${MAX_YOUTUBE_TITEL} Zeichen).`);
  if (i.kanaele.length === 0) l.push("Wähle mindestens einen Kanal.");
  if (!i.geplantFuer) l.push("Lege Datum und Uhrzeit fest.");
  else if (i.geplantFuer.getTime() <= jetzt.getTime()) l.push("Datum und Uhrzeit liegen in der Vergangenheit.");
  if (!i.text.trim()) l.push("Der Post braucht einen Text.");
  for (const k of i.kanaele) if (istKanal(k) && i.text.length > KANAL_LIMIT[k]) l.push(`Der Text ist für ${KANAL_NAME[k]} zu lang (höchstens ${KANAL_LIMIT[k]} Zeichen).`);
  return l;
}

export function nummerText(nummer: number): string {
  return `SM-${nummer}`;
}

/** UTM-Link für einen Post und Kanal (Klicks und Registrierungen werden nur als Summen gezählt, nie je Person) */
export function utmLink(kanal: Kanal, nummer: number, basis = "https://prepped.at"): string {
  const q = new URLSearchParams({ utm_source: kanal, utm_medium: "social", utm_campaign: nummerText(nummer).toLowerCase() });
  return `${basis}/?${q.toString()}`;
}

export type Kennzahlen = { reichweite: number; saves: number; shares: number; klicks: number; registrierungen: number };
export const KENNZAHL_FELDER = ["reichweite", "saves", "shares", "klicks", "registrierungen"] as const;
export const LEERE_KENNZAHLEN: Kennzahlen = { reichweite: 0, saves: 0, shares: 0, klicks: 0, registrierungen: 0 };

/** Liest gespeicherte Kennzahlen; unbrauchbare oder fremde Felder werden verworfen (nur diese fünf Summen sind erlaubt) */
export function kennzahlenLesen(json: string | null | undefined): Kennzahlen | null {
  if (!json) return null;
  try {
    const roh: unknown = JSON.parse(json);
    if (typeof roh !== "object" || roh === null) return null;
    const k = { ...LEERE_KENNZAHLEN };
    for (const f of KENNZAHL_FELDER) {
      const w = (roh as Record<string, unknown>)[f];
      k[f] = typeof w === "number" && Number.isFinite(w) && w >= 0 ? Math.round(w) : 0;
    }
    return k;
  } catch {
    return null;
  }
}

export function kennzahlenSumme(liste: (Kennzahlen | null)[]): Kennzahlen {
  const s = { ...LEERE_KENNZAHLEN };
  for (const k of liste) if (k) for (const f of KENNZAHL_FELDER) s[f] += k[f];
  return s;
}

/** Wochentage Mo–So ab einem Montag (Tag „2026-12-14“) */
export function wochenTage(montag: string): string[] {
  const [j, m, t] = montag.split("-").map(Number) as [number, number, number];
  return [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(Date.UTC(j, m - 1, t + i)).toISOString().slice(0, 10));
}

/** Montag der Woche eines Tages */
export function montagVon(tag: string): string {
  const [j, m, t] = tag.split("-").map(Number) as [number, number, number];
  const d = new Date(Date.UTC(j, m - 1, t));
  const wt = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(j, m - 1, t - wt)).toISOString().slice(0, 10);
}

/** Kalenderwoche (ISO) */
export function kalenderwoche(tag: string): number {
  const [j, m, t] = tag.split("-").map(Number) as [number, number, number];
  const d = new Date(Date.UTC(j, m - 1, t));
  const wt = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wt + 3);
  const ersterDonnerstag = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - ersterDonnerstag.getTime()) / 86_400_000 - 3 + ((ersterDonnerstag.getUTCDay() + 6) % 7)) / 7);
}

/** Der Satz unter der Überschrift: „2 Posts warten auf Freigabe, nächster Post heute 18:00.“ */
export function socialSatz(wartend: number, naechster: { tag: string; uhr: string } | null, heute: string): string {
  const teil1 = wartend === 0 ? "Kein Post wartet auf Freigabe" : wartend === 1 ? "1 Post wartet auf Freigabe" : `${wartend} Posts warten auf Freigabe`;
  if (!naechster) return `${teil1}, nichts geplant.`;
  const tag = naechster.tag === heute ? "heute" : naechster.tag.split("-").reverse().slice(0, 2).map(Number).join(".") + ".";
  return `${teil1}, nächster Post ${tag} ${naechster.uhr}.`;
}

/** Hashtags bereinigen: Leerzeichen getrennt, jedes mit #, ohne Doppelte, höchstens 10 */
export function hashtagsBereinigen(roh: string): string {
  const teile = roh.split(/[\s,]+/).map((x) => x.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")).filter(Boolean);
  return [...new Set(teile)].slice(0, 10).map((x) => `#${x}`).join(" ");
}

/* ---------- Marken-Ordner ---------- */

export const MARKE_KANAELE = ["instagram", "tiktok", "linkedin", "youtube", "schulen"] as const;
export const MARKE_KANAL_NAME: Record<(typeof MARKE_KANAELE)[number], string> = { instagram: "Instagram", tiktok: "TikTok", linkedin: "LinkedIn", youtube: "YouTube", schulen: "Schulen" };
export const LIZENZEN = ["eigen", "frei_cc", "nur_intern"] as const;
export type Lizenz = (typeof LIZENZEN)[number];
export const LIZENZ_NAME: Record<Lizenz, string> = { eigen: "eigenes Material", frei_cc: "frei (CC)", nur_intern: "nur intern" };
export const MARKE_ARTEN = ["foto", "video"] as const;
export const MAX_MOTIV = 160;

/* ---------- Videodatenbank (Videos im Marken-Ordner mit Stil, Thema, Stimme, Skript) ---------- */

export const VIDEO_STATUS = ["bereit", "verwendet", "archiv"] as const;
export type VideoStatus = (typeof VIDEO_STATUS)[number];
export const VIDEO_STATUS_NAME: Record<VideoStatus, string> = { bereit: "Bereit", verwendet: "Schon gepostet", archiv: "Archiv" };
export const istVideoStatus = (x: unknown): x is VideoStatus => typeof x === "string" && (VIDEO_STATUS as readonly string[]).includes(x);
/** Vorschläge für den Stil (frei wählbar, damit neue Stile ohne Änderung gehen) */
export const VIDEO_STILE = ["Kinetische Typo", "Handy-POV", "Duell / Split-Screen", "Karopapier / Notizzettel", "Retro-Arcade", "Was wäre wenn (3D)", "Klassenchat-Mix"] as const;
export const MAX_VIDEO_FELD = 120;
/** Videos dürfen größer sein als Bilder (Hochladen im Marken-Ordner); alles andere bleibt bei MAX_DATEI_BYTES */
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
/** So viele Tage nach „Schon gepostet“ löscht der Worker die Videodatei. Thema, Stil, Skript und Stand bleiben in der Datenbank. */
export const VIDEO_AUFBEWAHRUNG_TAGE = 14;
/** Ist die Videodatei zum Löschen fällig? (nur gepostete, noch vorhandene, nach Ablauf der Frist) */
export function videoDateiFaellig(v: { videoStatus: string; verwendetAm: Date | null; dateiGeloeschtAm: Date | null }, jetzt: Date): boolean {
  if (v.videoStatus !== "verwendet" || !v.verwendetAm || v.dateiGeloeschtAm) return false;
  return jetzt.getTime() - v.verwendetAm.getTime() >= VIDEO_AUFBEWAHRUNG_TAGE * 24 * 60 * 60 * 1000;
}
/** Ab so vielen (oder weniger) einsatzbereiten Videos warnt das HQ: Bei einem Video pro Tag reicht der Vorrat dann nur noch für diese Tage. */
export const VIDEO_VORRAT_WARNUNG = 3;
export type VideoVorratStufe = "ok" | "knapp" | "leer";
/** Wie voll ist der Vorrat? `bereit` = Videos mit Stand „Bereit“, freigegeben und mit Datei; `wartend` = bereit, aber noch ohne Freigabe */
export function videoVorrat(bereit: number, wartend = 0): { stufe: VideoVorratStufe; text: string } {
  const frei = wartend > 0 ? ` ${wartend} ${wartend === 1 ? "weiteres wartet" : "weitere warten"} noch auf Freigabe.` : "";
  if (bereit <= 0) return { stufe: "leer", text: `Kein Video mehr bereit.${frei} Ohne neues Video gibt es morgen keinen Tagespost.` };
  if (bereit <= VIDEO_VORRAT_WARNUNG) return { stufe: "knapp", text: `Nur noch ${bereit} ${bereit === 1 ? "Video" : "Videos"} bereit, das reicht für ${bereit} ${bereit === 1 ? "Tag" : "Tage"}.${frei}` };
  return { stufe: "ok", text: `${bereit} Videos bereit.` };
}
/** Zählt den Vorrat aus Videos des Marken-Ordners */
export function videoVorratZaehlen(videos: { art: string; videoStatus: string; freigabe: string; dateiGeloeschtAm: Date | null }[]): { bereit: number; wartend: number } {
  let bereit = 0, wartend = 0;
  for (const v of videos) {
    if (v.art !== "video" || v.videoStatus !== "bereit" || v.dateiGeloeschtAm) continue;
    if (v.freigabe === "freigegeben") bereit++; else wartend++;
  }
  return { bereit, wartend };
}
export const groesseGrenzeText = (art: "foto" | "video"): string => (art === "video" ? "300 MB" : "50 MB");
export const MAX_SKRIPT = 4000;
/** Ein Video ist „unbeschrieben“, solange Thema und Stil fehlen: Dann fragt die KI nach, bevor sie es in eine Mappe nimmt */
export const videoUnbeschrieben = (v: { thema: string; stil: string }): boolean => v.thema.trim() === "" || v.stil.trim() === "";

export const FARBEN = [
  { name: "Ink", hex: "#111111", info: "Text, dunkle Flächen, Text auf Limette" },
  { name: "Papier", hex: "#f2f2ec", info: "Hintergrund hell, Text auf Ink" },
  { name: "Limette", hex: "#c6f432", info: "Akzent: ein Wort, ein Balken, ein Knopf. Höchstens ein Zehntel der Fläche." },
  { name: "Grau 700", hex: "#5c5c55", info: "Nebentext, Quellen, Datum" },
  { name: "Grau 300", hex: "#dcdcd3", info: "Linien und Rahmen" },
  { name: "Grau 100", hex: "#e9e9e1", info: "ruhige Flächen hinter Text" },
] as const;

export const LOGO_REGELN: { ja: boolean; text: string }[] = [
  { ja: true, text: "Das Logo nie nachbauen: immer die Originaldatei nehmen (Mindestgröße 24 px)." },
  { ja: true, text: "Zeichen immer mit Schutzraum von einer halben Zeichenbreite." },
  { ja: true, text: "Text auf Limette immer in Ink (#111)." },
  { ja: false, text: "Kein Verzerren, Drehen, Schatten oder Verlauf." },
  { ja: false, text: "Keine weiße Schrift auf Limette, kein Limetten-Text auf Papier." },
  { ja: false, text: "Zeichen nicht neu einfärben." },
];

export const SCHRIFTEN = [
  { name: "Inter Tight 800 / 700", wofuer: "Überschriften, Cover, Zahlen", probe: "Lernen, das hängen bleibt." },
  { name: "Inter 400 / 500 / 600", wofuer: "Fließtext, Captions", probe: "Du baust deine Lernseite selbst. Prepped hilft dir, sie zu verstehen und zu wiederholen." },
];
export const SCHRIFT_REGEL = "Größen: Reel-Cover Überschrift mindestens 64 px, Karussell 48 px, Fließtext nie unter 28 px auf 1080 px Breite. Keine dritte Schrift.";

export const TON: { wer: string; anrede: string; regel: string; beispiel: string }[] = [
  { wer: "Schüler:innen", anrede: "du · locker, kurz", regel: "Duzen, auf Augenhöhe, kein Jugendsprache-Krampf. Ein Gedanke pro Satz.", beispiel: "Du schaffst das. Hier ist dein Plan für die Matura." },
  { wer: "Eltern", anrede: "Sie · ruhig, klar", regel: "Siezen, Nutzen und Datenschutz zuerst, keine Druckmache.", beispiel: "Sie sehen nie die privaten Lernseiten Ihres Kindes. Das ist Absicht." },
  { wer: "Schulen, Lehrkräfte", anrede: "Sie · sachlich", regel: "Siezen, konkrete Abläufe, Ansprechperson nennen.", beispiel: "Für Ihre Klasse richten wir den Zugang in 10 Minuten ein." },
  { wer: "LinkedIn", anrede: "wir · Gründer-Sicht", regel: "Wir-Form, ehrliche Zahlen, kein Buzzword-Bingo.", beispiel: "2.900 Konten in der Startphase: Das haben wir daraus gelernt." },
];

export const NICHT_SCHREIBEN: { regel: string; nicht: string; besser: string }[] = [
  { regel: "Keine Kaufaufforderung an Kinder und Jugendliche", nicht: "Hol dir jetzt Plus!", besser: "Preise nur an Eltern und Schulen kommunizieren" },
  { regel: "Keine Erfolgsversprechen", nicht: "Garantiert bestanden", besser: "Hilft dir, regelmäßig zu wiederholen" },
  { regel: "Keine Abwertung von Schule oder Lehrkräften", nicht: "Dein Lehrer erklärt es schlecht", besser: "Noch einmal anders erklärt" },
  { regel: "Kein Beschämen wegen Noten oder Lerntempo", nicht: "Nur Faule lernen am letzten Tag", besser: "Last minute? So holst du das Meiste raus." },
  { regel: "Kein Schummeln bewerben", nicht: "KI macht deine Hausübung", besser: "KI fragt dich ab" },
  { regel: "Keine erkennbaren Schüler:innen ohne Einwilligung", nicht: "Fotos aus Klassen, echte Namen", besser: "Hände, Schreibtisch, Testkonten; unter 14 Einwilligung der Eltern" },
];

export const HASHTAG_REGELN: { kanal: string; regel: string }[] = [
  { kanal: "Instagram", regel: "3–5 Hashtags am Ende, immer #prepped, dazu ein Thema." },
  { kanal: "TikTok", regel: "Höchstens 3, kein #fyp oder #viral. Suchbegriffe lieber in den ersten Satz." },
  { kanal: "LinkedIn", regel: "0–3 Hashtags, sachlich." },
  { kanal: "Nie", regel: "Keine fremden Trend-Hashtags ohne Bezug, keine Schulnamen ohne Zustimmung der Schule." },
];
export const HASHTAG_STANDARD = "#prepped #lernen #matura2027";
export const HASHTAG_SCHLUESSEL = "marke_hashtags";
export const EINWILLIGUNG_HINWEIS = "Keine erkennbaren Schüler:innen ohne schriftliche Einwilligung. Neue Dateien warten auf Freigabe durch Alex.";

/** Nur https-Links zu Vorlagen (kein javascript:, kein http) */
export function vorlagenLinkOk(link: string): boolean {
  try {
    const u = new URL(link);
    return u.protocol === "https:" && u.hostname.length > 3;
  } catch {
    return false;
  }
}

/**
 * Kanäle nach dem Verschieben im Wochenplan: Der Post wandert von Kanal `von` zu Kanal `nach`. Hat er `nach` schon, fällt `von`
 * einfach weg (kein doppelter Kanal); ist `von` gar nicht gesetzt, ist es ein Fehler (null). Gleicher Kanal: nichts ändert sich.
 */
export function kanaeleNachVerschieben(alt: readonly Kanal[], von: Kanal, nach: Kanal): Kanal[] | null {
  if (!alt.includes(von)) return null;
  if (von === nach) return [...alt];
  return KANAELE.filter((k) => (k === nach ? true : alt.includes(k) && k !== von));
}
