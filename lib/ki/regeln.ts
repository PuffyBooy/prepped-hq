import type { Stufe } from "@/lib/rechte-regeln";

/**
 * Reine Regeln für „KI verbinden“ (ohne Datenbank, darum gut testbar): Welche KI darf in welchem Bereich was?
 * Eine KI bekommt NIE mehr Rechte als die Rolle ihrer Person (docs/ARCHITEKTUR.md, „KI verbinden“):
 * Stufe der KI = das Kleinste aus (Rolle der Person, `ki_recht` der Rolle, eigene Einschränkung der Person, was es im Bereich überhaupt gibt).
 * Entschieden wird am Server bei JEDEM Werkzeug-Aufruf (lib/ki/mcp.ts), nie nur beim Verbinden.
 */

export type KiStufe = "keins" | "lesen" | "entwurf";
export type KiArt = "claude" | "chatgpt" | "andere";
export const KIS: readonly KiArt[] = ["claude", "chatgpt", "andere"];
export const KI_NAME: Record<KiArt, string> = { claude: "Claude", chatgpt: "ChatGPT", andere: "Andere (MCP)" };
export const istKi = (x: unknown): x is KiArt => typeof x === "string" && (KIS as readonly string[]).includes(x);
export const istKiStufe = (x: unknown): x is KiStufe => x === "keins" || x === "lesen" || x === "entwurf";

export const MCP_PFAD = "/mcp";

/** Was eine KI in einem Bereich überhaupt kann (mehr gibt es nicht, egal welche Rolle) */
export type KiBereich = { bereich: string; name: string; lesen: boolean; entwurf: boolean; lesenInfo: string; entwurfInfo: string; /** nur für den Owner (die Rolle „owner“), für niemanden sonst */ nurOwner?: boolean };

export const KI_BEREICHE: readonly KiBereich[] = [
  { bereich: "aufgaben", name: "Aufgaben", lesen: true, entwurf: true, lesenInfo: "suchen und lesen, was du sehen darfst", entwurfInfo: "Aufgaben anlegen und bearbeiten, je nach Automatik sofort oder nach deiner Bestätigung; Löschen immer nach deiner Bestätigung" },
  { bereich: "kalender", name: "Kalender", lesen: true, entwurf: true, lesenInfo: "Termine und Deadlines", entwurfInfo: "Termine anlegen und ändern, je nach Automatik sofort oder nach deiner Bestätigung; Löschen immer nach deiner Bestätigung" },
  { bereich: "chat", name: "Chat", lesen: true, entwurf: true, lesenInfo: "Kanäle, in denen du Mitglied bist (keine Direktnachrichten)", entwurfInfo: "Nachrichten senden und löschen nur nach deiner Bestätigung" },
  { bereich: "zahlen", name: "Zahlen", lesen: true, entwurf: false, lesenInfo: "Summen und die häufigsten Fehler, nie einzelne Personen", entwurfInfo: "" },
  { bereich: "wissen", name: "Wissen", lesen: true, entwurf: true, lesenInfo: "Seiten suchen und lesen", entwurfInfo: "Seiten anlegen, ergänzen und kommentieren, je nach Automatik sofort oder nach deiner Bestätigung; Löschen immer nach deiner Bestätigung" },
  { bereich: "social", name: "Social Media", lesen: true, entwurf: true, lesenInfo: "Post-Entwürfe und Plan", entwurfInfo: "Post-Entwürfe anlegen und ändern; Veröffentlichen und Löschen nur nach deiner Bestätigung" },
  { bereich: "foerderungen", name: "Fristen", lesen: true, entwurf: true, lesenInfo: "Fristen und Förderanträge", entwurfInfo: "Fristen und Anträge anlegen und ändern, je nach Automatik sofort oder nach deiner Bestätigung; Löschen immer nach deiner Bestätigung" },
  { bereich: "postfach", name: "Postfach", lesen: true, entwurf: true, lesenInfo: "nur Betreff und Status der Mails", entwurfInfo: "Antwort-Entwurf, Gespräche ordnen; Senden nur nach deiner Bestätigung" },
  { bereich: "team", name: "Team (nur Owner)", lesen: true, entwurf: true, nurOwner: true, lesenInfo: "es gibt nichts zu lesen, nur Vorschläge", entwurfInfo: "Einladen, Zugänge-Liste und Rechte der Rollen, immer nur nach deiner Bestätigung" },
];
export const kiBereich = (bereich: string): KiBereich | undefined => KI_BEREICHE.find((b) => b.bereich === bereich);

const RANG: Record<KiStufe, number> = { keins: 0, lesen: 1, entwurf: 2 };
export const kleinere = (a: KiStufe, b: KiStufe): KiStufe => (RANG[a] <= RANG[b] ? a : b);
export const stufeGenuegt = (stufe: KiStufe, art: "lesen" | "entwurf"): boolean => RANG[stufe] >= RANG[art];

/** Bereiche, die eine KI erst nach ausdrücklicher Erlaubnis sieht (private Gespräche, Geschäftszahlen) */
export const NUR_AUF_WUNSCH: readonly string[] = ["chat", "zahlen", "team"];

/** Standard, wenn der Owner für die Rolle nichts eingestellt hat: voll = Entwürfe, lesen = lesen, keins = keins. Externe: nur Social Media. */
export function standardKiStufe(rolleSchluessel: string | null, rolleStufe: Stufe, bereich: string): KiStufe {
  if (rolleSchluessel === "extern" && bereich !== "social") return "keins";
  return rolleStufe === "voll" ? "entwurf" : rolleStufe === "lesen" ? "lesen" : "keins";
}

/** Eigene Einschränkung („Was meine KI darf“): Einträge wie „aufgaben:entwurf“ oder „kalender:lesen“ sind abgewählt */
export function ausListe(json: string | null | undefined): string[] {
  try {
    const x: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(x) ? x.filter((e): e is string => typeof e === "string" && /^[a-z]+:(lesen|entwurf)$/.test(e)) : [];
  } catch {
    return [];
  }
}

export type StufeEingabe = {
  bereich: string;
  rolleSchluessel: string | null;
  /** Stufe der Rolle in der Rechte-Matrix (inklusive Einladung-Einschränkung), aus lib/rechte-regeln.ts */
  rolleStufe: Stufe;
  /** `ki_recht` der Rolle; undefined = Standard */
  kiRecht: KiStufe | undefined;
  /** abgewählte Fähigkeiten der Person */
  aus: readonly string[];
};

/** Das Herzstück: Was darf die KI dieser Person in diesem Bereich? */
export function kiStufeFuer(e: StufeEingabe): KiStufe {
  const b = kiBereich(e.bereich);
  if (!b) return "keins";
  // Chat und Zahlen sind NICHT automatisch an: erst wenn Owner oder Person es ausdrücklich erlaubt (kiRecht)
  const ohneWahl: KiStufe = NUR_AUF_WUNSCH.includes(e.bereich) ? "keins" : standardKiStufe(e.rolleSchluessel, e.rolleStufe, e.bereich);
  let stufe: KiStufe = e.kiRecht ?? ohneWahl;
  // nie mehr als die Rolle selbst
  stufe = kleinere(stufe, standardKiStufe(null, e.rolleStufe, e.bereich));
  // nie mehr, als es in diesem Bereich gibt
  if (!b.entwurf) stufe = kleinere(stufe, "lesen");
  if (!b.lesen) stufe = "keins";
  if (b.nurOwner && e.rolleSchluessel !== "owner") return "keins";
  if (e.aus.includes(`${e.bereich}:lesen`)) return "keins";
  if (e.aus.includes(`${e.bereich}:entwurf`)) stufe = kleinere(stufe, "lesen");
  return stufe;
}

/** Wer darf eine KI verbinden? (Owner stellt es ein, Standard: alle internen) */
export type WerDarf = "intern" | "extern" | "niemand";
export const istWerDarf = (x: unknown): x is WerDarf => x === "intern" || x === "extern" || x === "niemand";
export function darfVerbinden(wer: WerDarf, istExternesKonto: boolean, istOwner: boolean): boolean {
  if (wer === "niemand") return false;
  if (istOwner) return true;
  return istExternesKonto ? wer === "extern" : true;
}

/** Feste Regeln: gelten für alle Rollen und alle KIs, auch für den Owner, und sind nicht abschaltbar */
export const FESTE_REGELN: readonly string[] = [
  "Keine KI sieht je Passwörter, Schlüssel oder Zugangsdaten.",
  "Keine KI sieht private Lerninhalte, Tutor-Chats oder Uploads von Schüler:innen.",
  "Prepped-Nutzerdaten gibt es nie über die KI, nur im HQ selbst.",
  "Senden, Veröffentlichen, Löschen, Einladen und Rechte ändern gehen nur nach Bestätigung durch einen Menschen im HQ, auch bei „Automatisch“.",
  "Keine KI ändert ihre eigenen Einstellungen (Automatik, Pause), löscht das KI-Protokoll, ändert die Owner-Rolle oder sieht Notfall-Einsicht.",
  "Jeder Aufruf steht im Protokoll, auch reines Lesen.",
  "Für alle KIs gelten dieselben Regeln und Rechte, egal von welchem Anbieter.",
];

export const NIE_SIEHT: readonly string[] = [
  "Passwörter, Schlüssel und Zugangsdaten",
  "Private Lernseiten, Tutor-Chats und Uploads von Schüler:innen",
  "Einzelne Prepped-Konten und ihre Daten",
];

export const BEISPIELE: readonly string[] = [
  "Welche Aufgaben sind diese Woche bei mir fällig?",
  "Was steht morgen in meinem Kalender?",
  "Welche Fristen laufen in den nächsten 30 Tagen ab?",
  "Lege einen Aufgaben-Entwurf an: Story zu Lernmythen planen, bis Freitag.",
  "Such im Wissen nach „Onboarding“ und fass es kurz zusammen.",
  "Was gibt es Neues in #general?",
  "Wie viele neue Konten gab es in den letzten 30 Tagen, und was sind die häufigsten Fehler?",
  "Trag am Donnerstag um 16:00 einen Termin „Reel-Dreh“ ein.",
  "Entwirf eine Chat-Nachricht für #general: Das Team-Meeting beginnt um 10:00.",
];

export const MCP_URL_BEISPIEL = "https://team.prepped.at/mcp";

/** Wie lange eine Zeile im KI-Protokoll bleibt (Entwurf: „Einträge werden 12 Monate aufbewahrt“) */
export const KI_PROTOKOLL_TAGE = 365;

/** Entwürfe, die niemand bestätigt, verfallen nach so vielen Tagen */
export const ENTWURF_TAGE = 14;
