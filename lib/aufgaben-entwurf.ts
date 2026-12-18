import { datumAus } from "@/lib/aufgaben-regeln";
import { vereinfachen } from "@/lib/suche-regeln";

/**
 * Die Eingabezeile „Neue Aufgabe anlegen“ zerlegen (docs/SEITEN.md): `@person` (Vorname), `#projekt` (Name, Leerzeichen
 * als Bindestrich), `bis <Datum>`. Was erkannt wird, kommt aus dem Titel heraus; was nicht passt (unbekannte Person,
 * unbekanntes Projekt, kein Datum), bleibt im Titel stehen. `personen` und `projekte` sind die bekannten Namen.
 */

export type EntwurfErgebnis = { titel: string; person: string | null; projekt: string | null; frist: string | null };
type Bekannt = { id: string; name: string };

const norm = (s: string) => vereinfachen(s).replace(/[\s_]+/g, "-");

export function entwurfLesen(text: string, heute: string, personen: readonly Bekannt[], projekte: readonly Bekannt[]): EntwurfErgebnis {
  let t = ` ${text} `;
  let person: string | null = null;
  let projekt: string | null = null;
  let frist: string | null = null;

  const pm = /(?<![\p{L}\p{N}_@.])@([\p{L}][\p{L}\p{N}-]*)/u.exec(t);
  if (pm?.[1]) {
    const gesucht = vereinfachen(pm[1]);
    const treffer = personen.filter((p) => vereinfachen(p.name.split(/\s+/)[0] ?? "") === gesucht);
    // Zwei Personen mit demselben Vornamen: lieber nichts raten
    if (treffer.length === 1 && treffer[0]) {
      person = treffer[0].id;
      t = t.replace(pm[0], " ");
    }
  }

  const hm = /(?<![\p{L}\p{N}_])#([\p{L}\p{N}][\p{L}\p{N}-]*)/u.exec(t);
  if (hm?.[1]) {
    const gesucht = norm(hm[1]);
    const genau = projekte.filter((p) => norm(p.name) === gesucht);
    const anfang = projekte.filter((p) => norm(p.name).startsWith(gesucht));
    const treffer = genau.length === 1 ? genau : anfang;
    if (treffer.length === 1 && treffer[0]) {
      projekt = treffer[0].id;
      t = t.replace(hm[0], " ");
    }
  }

  const bm = /\sbis\s+(\S+)/i.exec(t);
  if (bm?.[1]) {
    const d = datumAus(bm[1], heute);
    if (d) {
      frist = d;
      t = t.replace(bm[0], " ");
    }
  }
  return { titel: t.replace(/\s+/g, " ").trim(), person, projekt, frist };
}
