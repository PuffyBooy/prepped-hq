import { ALLE_PUNKTE } from "@/lib/menue";

/**
 * Reine Regeln für die ⌘K-Suche (ohne Datenbank, gut testbar). Die Suche am Server (lib/suche.ts) benutzt sie.
 * Groß/Klein und Umlaute sind egal („Foerderungen“ findet „Förderungen“, „zahlen“ findet „Zahlen“).
 */

export type SeitenTreffer = { art: "seite"; name: string; href: string; wo: string };
export type PersonenTreffer = { art: "person"; name: string; wo: string; href: string };
/** Inhalte: Wissen-Seiten (Titel + Bereich) und Social-Posts (nur Titel). Nie Text oder Caption. */
export type InhaltsTreffer = { art: "wissen" | "post"; name: string; wo: string; href: string };
export type Treffer = SeitenTreffer | PersonenTreffer | InhaltsTreffer;

/** Vereinfacht für den Vergleich: klein, ohne Akzente, ä→ae ö→oe ü→ue ß→ss */
export function vereinfachen(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** Zusatzseiten, die nicht im Menü stehen, aber auffindbar sein sollen */
const ZUSATZ = [{ bereich: null as string | null, name: "Mein Konto", href: "/konto", wo: "Seite · 2FA, Passkeys" }];

/**
 * Seiten, die zur Eingabe passen. `sichtbar` sind die Bereiche, für die die Person das Recht hat
 * (lib/rechte-regeln.ts, sichtbareBereiche): Was sie nicht sehen darf, taucht auch in der Suche nicht auf.
 */
export function seitenSuchen(eingabe: string, sichtbar: readonly string[], grenze = 8): SeitenTreffer[] {
  const q = vereinfachen(eingabe);
  const erlaubt = new Set(sichtbar);
  const kandidaten = [
    ...ALLE_PUNKTE.filter((p) => erlaubt.has(p.bereich)).map((p) => ({
      name: p.name,
      href: p.href,
      wo: p.bereit ? "Seite" : `Seite · kommt in Etappe ${p.etappe}`,
    })),
    ...ZUSATZ,
  ];
  return kandidaten
    .filter((k) => q === "" || vereinfachen(k.name).includes(q))
    .slice(0, grenze)
    .map((k) => ({ art: "seite", name: k.name, href: k.href, wo: k.wo }));
}

/** Eingabe für die Datenbank-Suche vorbereiten: LIKE-Sonderzeichen unschädlich machen */
export function likeMuster(eingabe: string): string {
  return `%${eingabe.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
}
