/**
 * Reine Regeln für das Postfach (ohne Datenbank, gut testbar): Namen, Zuordnung einer Mail zu einem Gespräch, Kürzen von
 * Adressen, Wer sieht welche Adresse, Prüfung neuer Adressen. Die Datenbank-Teile stehen in lib/postfach/*.
 */

export const DOMAIN = "prepped.at";
/** Das persönliche Postfach des Gründers: sieht nur Alex (Owner), sonst niemand, auch kein Admin (docs/MAIL.md, „Sicherheit“) */
export const ALEX_ADRESSE = `alex@${DOMAIN}`;

export const KATEGORIEN = [
  { id: "datenschutz", name: "Datenschutz" },
  { id: "konto", name: "Konto" },
  { id: "schulzugang", name: "Schulzugang" },
  { id: "presse", name: "Presse" },
  { id: "bug", name: "Bug" },
  { id: "feature", name: "Feature-Wunsch" },
  { id: "rechnung", name: "Rechnung" },
  { id: "foerderung", name: "Förderung" },
  { id: "feedback", name: "Feedback" },
  { id: "spam", name: "Spam" },
  { id: "sonstiges", name: "Sonstiges" },
] as const;
export type Kategorie = (typeof KATEGORIEN)[number]["id"];
export const istKategorie = (x: unknown): x is Kategorie => KATEGORIEN.some((k) => k.id === x);
export const kategorieName = (id: string): string => KATEGORIEN.find((k) => k.id === id)?.name ?? "Sonstiges";

export const PRIOS = ["hoch", "mittel", "niedrig"] as const;
export type Prio = (typeof PRIOS)[number];
export const PRIO_NAME: Record<Prio, string> = { hoch: "Hoch", mittel: "Mittel", niedrig: "Niedrig" };
export const istPrio = (x: unknown): x is Prio => (PRIOS as readonly string[]).includes(x as string);

export const STATUS = ["offen", "wartet", "erledigt"] as const;
export type GespraechStatus = (typeof STATUS)[number];
export const STATUS_NAME: Record<GespraechStatus, string> = { offen: "Offen", wartet: "Wartet auf Antwort", erledigt: "Erledigt" };
export const istStatus = (x: unknown): x is GespraechStatus => (STATUS as readonly string[]).includes(x as string);

export const QUELLEN = ["mail", "prepped_feedback", "prepped_fehler", "prepped_wunsch", "prepped_schule"] as const;
export type Quelle = (typeof QUELLEN)[number];
export const QUELLE_NAME: Record<Quelle, string> = { mail: "Mail", prepped_feedback: "Feedback aus Prepped", prepped_fehler: "Fehler melden (Prepped)", prepped_wunsch: "Wunsch aus Prepped", prepped_schule: "Schulanfrage aus Prepped" };
export const istQuelle = (x: unknown): x is Quelle => (QUELLEN as readonly string[]).includes(x as string);

export const ADRESS_ARTEN = ["persoenlich", "team", "alias"] as const;
export type AdressArt = (typeof ADRESS_ARTEN)[number];
export const ADRESS_ART_NAME: Record<AdressArt, string> = { persoenlich: "Persönlich", team: "Team-Postfach", alias: "Weiterleitung" };

export const VERKNUEPFT_ART_NAME = { aufgabe: "Aufgabe", bug: "Bug", idee: "Produktidee" } as const;

export const MAX_BETREFF = 200;
export const MAX_TEXT = 20_000;
export const MAX_NOTIZ = 5_000;
/** Erledigte Gespräche werden nach 24 Monaten gelöscht (docs/MAIL.md, docs/DATENSCHUTZ.md) */
export const ERLEDIGT_MONATE = 24;

// ---------- Datenschutz in Listen ----------

/** „martina@gmx.at“ -> „m•••@gmx.at“. Mail-Adressen von Nutzer:innen werden in Listen immer so gezeigt (docs/SEITEN.md). */
export function kuerzeAdresse(mail: string): string {
  const m = mail.trim();
  const at = m.lastIndexOf("@");
  if (at < 1) return m ? "•••" : "";
  return `${m.slice(0, 1)}•••${m.slice(at)}`;
}

// ---------- Wer sieht welche Adresse ----------

/**
 * Darf diese Person Gespräche der Adresse sehen? Nur laut `postfach_zugriff`. Das Postfach alex@ sehen nur Alex selbst
 * (Owner mit Zugriffs-Eintrag); ein Admin sieht es auch dann nicht, wenn ihm jemand den Zugriff einträgt.
 */
export function adresseSichtbar(adresse: string, hatZugriffEintrag: boolean, istOwner: boolean): boolean {
  if (adresse.toLowerCase() === ALEX_ADRESSE) return hatZugriffEintrag && istOwner;
  return hatZugriffEintrag;
}

/** Wer darf diese Adresse in die Zugriffsliste bekommen? (alex@ nur der Owner) */
export const zugriffMoeglich = (adresse: string, istOwnerKonto: boolean): boolean => adresse.toLowerCase() !== ALEX_ADRESSE || istOwnerKonto;

/** Adressen anlegen, ändern und Zugriff vergeben dürfen nur Owner und Admin */
export const darfAdressenVerwalten = (rolleSchluessel: string | null): boolean => rolleSchluessel === "owner" || rolleSchluessel === "admin";

// ---------- Neue Adresse prüfen ----------

const RESERVIERT = new Set(["postmaster", "abuse", "mailer-daemon", "root", "hostmaster", "webmaster", "noreply", "no-reply", "dmarc", "admin"]);

/** Gibt einen Fehlertext zurück oder `null`, wenn der lokale Teil (vor dem @) in Ordnung ist */
export function lokalTeilFehler(lokal: string): string | null {
  const l = lokal.trim().toLowerCase();
  if (!l) return "Bitte den Teil vor dem @ angeben.";
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(l) || l.endsWith(".") || l.includes("..")) return "Adresse: nur Kleinbuchstaben, Ziffern, Punkt oder Bindestrich.";
  if (l.length > 40) return "Der Teil vor dem @ darf höchstens 40 Zeichen haben.";
  if (RESERVIERT.has(l)) return `${l}@${DOMAIN} ist für das System reserviert.`;
  return null;
}

export const vollAdresse = (lokal: string): string => `${lokal.trim().toLowerCase()}@${DOMAIN}`;

// ---------- Gespräche zuordnen ----------

/** „<abc@x>“ oder „abc@x“ -> „abc@x“ (kleingeschrieben); leer, wenn nichts Brauchbares drinsteht */
export function messageIdNormal(roh: string | null | undefined): string {
  if (!roh) return "";
  const m = roh.match(/<([^<>\s]+)>/);
  return (m?.[1] ?? roh).trim().toLowerCase();
}

/** Alle Message-IDs aus „In-Reply-To“ oder „References“ (mehrere in spitzen Klammern, durch Leerzeichen getrennt) */
export function messageIdListe(roh: string | string[] | null | undefined): string[] {
  const text = Array.isArray(roh) ? roh.join(" ") : (roh ?? "");
  const treffer = text.match(/<[^<>\s]+>/g) ?? [];
  const liste = treffer.length > 0 ? treffer.map(messageIdNormal) : text.split(/\s+/).map(messageIdNormal);
  return [...new Set(liste.filter(Boolean))];
}

export type EingehendeMail = { messageId: string; inReplyTo: string[]; references: string[] };

/**
 * Zu welchem Gespräch gehört die Mail? `bekannt` kennt Message-IDs bereits gespeicherter Nachrichten (normalisiert) und gibt
 * deren Gespräch zurück. Zuerst „In-Reply-To“ (genaueste Angabe), dann „References“ von hinten nach vorn (die jüngste zuerst).
 * Ohne Treffer ist es ein neues Gespräch (`null`). Bewusst NICHT nach Betreff: gleiche Betreffzeilen sind oft verschiedene Fälle.
 */
export function gespraechZuordnen(mail: EingehendeMail, bekannt: (messageId: string) => string | null): string | null {
  for (const id of mail.inReplyTo) {
    const g = bekannt(id);
    if (g) return g;
  }
  for (const id of [...mail.references].reverse()) {
    const g = bekannt(id);
    if (g) return g;
  }
  return null;
}

/** „Re: AW: Frage“ -> „Frage“ (nur zur Anzeige) */
export function betreffSauber(betreff: string): string {
  const t = betreff.replace(/^\s*((re|aw|fwd?|wg)\s*:\s*)+/i, "").trim();
  return (t || "(ohne Betreff)").slice(0, MAX_BETREFF);
}

/** Antwort-Betreff: genau ein „Re: “ davor */
export const antwortBetreff = (betreff: string): string => `Re: ${betreffSauber(betreff)}`;

// ---------- Anzeige ----------

/** Wartezeit in ganzen Stunden seit der letzten eingehenden Nachricht */
export const wartezeitStunden = (seit: Date, jetzt: Date = new Date()): number => Math.max(0, Math.floor((jetzt.getTime() - seit.getTime()) / 3_600_000));

export function wartezeitText(stunden: number): string {
  if (stunden < 1) return "gerade eben";
  if (stunden < 48) return `${stunden} Std.`;
  return `${Math.floor(stunden / 24)} Tage`;
}

/** Der eine Satz unter der Überschrift, z. B. „5 offen, 1 wartet seit 31 Std.“ */
export function seitenSatz(offen: number, aeltesteStunden: number | null): string {
  if (offen === 0) return "Alles beantwortet.";
  const teil = aeltesteStunden !== null && aeltesteStunden >= 24 ? `, das älteste wartet seit ${wartezeitText(aeltesteStunden)}` : "";
  return `${offen} offen${teil}.`.replace(/\.\.$/, ".");
}

/** Aus dem Anzeigenamen in „Name <adresse>“ (Kopfzeile von Mails) */
export function absenderZeile(name: string, adresse: string): string {
  const n = name.replace(/["<>\r\n]/g, "").trim();
  return n ? `${n} <${adresse}>` : adresse;
}
