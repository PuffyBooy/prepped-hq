/**
 * Reine Regeln für Wissen (ohne Datenbank, gut testbar): Bereiche, Sichtbarkeit, Kurznamen, [[Verknüpfungen]], Markdown-Zerlegung
 * und Vorlagen. Das Markdown wird NIE als HTML ausgegeben: `markdownBloecke` zerlegt es in Blöcke, die die Seite mit normalen
 * React-Elementen zeigt (kein Einschleusen von Skripten, auch nicht über Kommentare oder Seiten anderer).
 */

export const WISSEN_BEREICHE = [
  { id: "firma", name: "Firma" }, { id: "produkt", name: "Produkt" }, { id: "technik", name: "Technik" }, { id: "marketing", name: "Marketing" },
  { id: "support", name: "Support" }, { id: "team", name: "Team" }, { id: "besprechungen", name: "Besprechungen" }, { id: "berichte", name: "Berichte" },
] as const;
export type WissenBereich = (typeof WISSEN_BEREICHE)[number]["id"];
export const bereichIds = WISSEN_BEREICHE.map((b) => b.id) as [WissenBereich, ...WissenBereich[]];
export const bereichName = (id: string): string => WISSEN_BEREICHE.find((b) => b.id === id)?.name ?? id;

export const SICHTBARKEITEN = ["alle", "owner_admin", "extern"] as const;
export type Sichtbarkeit = (typeof SICHTBARKEITEN)[number];
export const SICHTBAR_NAME: Record<Sichtbarkeit, string> = { alle: "Alle im Team", owner_admin: "Nur Owner & Admin", extern: "Extern sichtbar" };
export const istSichtbarkeit = (x: unknown): x is Sichtbarkeit => typeof x === "string" && (SICHTBARKEITEN as readonly string[]).includes(x);

export const MAX_TITEL = 120;
export const MAX_INHALT = 100_000;
export const MAX_KOMMENTAR = 2000;

export type Leser = { owner: boolean; admin: boolean; extern: boolean };

/** Darf diese Person eine Seite mit dieser Sichtbarkeit sehen? (Der Server prüft zusätzlich das Recht „Wissen“.) */
export function seiteSichtbar(sicht: string, l: Leser): boolean {
  if (l.owner || l.admin) return true;
  if (sicht === "extern") return true;
  if (sicht === "alle") return !l.extern;
  return false;
}

/** Wer darf eine Seite ändern? Seiten „Nur Owner & Admin“ nur Owner und Admin, Externe nie. */
export function seiteAenderbar(sicht: string, l: Leser): boolean {
  if (l.extern) return false;
  return sicht === "owner_admin" ? l.owner || l.admin : true;
}

const UMLAUTE: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", Ä: "ae", Ö: "oe", Ü: "ue" };

/** Kurzname für die Adresse: „Konzept: Zusammen lernen“ wird „konzept-zusammen-lernen“ */
export function kurzname(titel: string): string {
  const s = titel.replace(/[äöüßÄÖÜ]/g, (c) => UMLAUTE[c] ?? c).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (s || "seite").slice(0, 80);
}

/** Alle Titel aus [[Verknüpfungen]] in einem Text (ohne Doppelte, in Reihenfolge) */
export function verknuepfungen(md: string): string[] {
  const titel: string[] = [];
  for (const m of md.matchAll(/\[\[([^\[\]\n]{1,120})\]\]/g)) {
    const t = (m[1] ?? "").trim();
    if (t && !titel.some((x) => x.toLowerCase() === t.toLowerCase())) titel.push(t);
  }
  return titel;
}

export type Teil = { art: "text"; text: string } | { art: "link"; titel: string } | { art: "fett"; text: string };

/** Eine Zeile in Text, **fett** und [[Verknüpfungen]] zerlegen */
export function inlineTeile(zeile: string): Teil[] {
  const teile: Teil[] = [];
  const re = /\[\[([^\[\]\n]{1,120})\]\]|\*\*([^*\n]+)\*\*/g;
  let pos = 0;
  for (const m of zeile.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > pos) teile.push({ art: "text", text: zeile.slice(pos, i) });
    if (m[1] !== undefined) teile.push({ art: "link", titel: m[1].trim() });
    else if (m[2] !== undefined) teile.push({ art: "fett", text: m[2] });
    pos = i + m[0].length;
  }
  if (pos < zeile.length) teile.push({ art: "text", text: zeile.slice(pos) });
  return teile;
}

export type Block =
  | { art: "h2" | "h3" | "absatz" | "hinweis"; teile: Teil[] }
  | { art: "liste"; punkte: Teil[][] }
  | { art: "checkliste"; punkte: { erledigt: boolean; teile: Teil[] }[] }
  | { art: "tabelle"; kopf: string[]; zeilen: string[][] };

/** Markdown (Überschriften ## und ###, Listen, Checklisten, > Hinweise, Tabellen) in Blöcke zerlegen */
export function markdownBloecke(md: string): Block[] {
  const bloecke: Block[] = [];
  const zeilen = md.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < zeilen.length; i++) {
    const z = (zeilen[i] ?? "").trimEnd();
    if (!z.trim()) continue;
    if (z.startsWith("### ")) { bloecke.push({ art: "h3", teile: inlineTeile(z.slice(4)) }); continue; }
    if (z.startsWith("## ") || z.startsWith("# ")) { bloecke.push({ art: "h2", teile: inlineTeile(z.replace(/^#+ /, "")) }); continue; }
    if (z.startsWith(">")) { bloecke.push({ art: "hinweis", teile: inlineTeile(z.replace(/^>\s?/, "")) }); continue; }
    const check = z.match(/^[-*] \[( |x|X)\] (.*)$/);
    if (check) {
      const vor = bloecke[bloecke.length - 1];
      const punkt = { erledigt: check[1] !== " ", teile: inlineTeile(check[2] ?? "") };
      if (vor?.art === "checkliste") vor.punkte.push(punkt); else bloecke.push({ art: "checkliste", punkte: [punkt] });
      continue;
    }
    const li = z.match(/^[-*] (.*)$/);
    if (li) {
      const vor = bloecke[bloecke.length - 1];
      const punkt = inlineTeile(li[1] ?? "");
      if (vor?.art === "liste") vor.punkte.push(punkt); else bloecke.push({ art: "liste", punkte: [punkt] });
      continue;
    }
    if (z.startsWith("|")) {
      const zellen = z.split("|").slice(1, -1).map((c) => c.trim());
      if (zellen.every((c) => /^:?-{2,}:?$/.test(c))) continue; // Trennzeile
      const vor = bloecke[bloecke.length - 1];
      if (vor?.art === "tabelle") vor.zeilen.push(zellen); else bloecke.push({ art: "tabelle", kopf: zellen, zeilen: [] });
      continue;
    }
    bloecke.push({ art: "absatz", teile: inlineTeile(z) });
  }
  return bloecke;
}

export type WissenVorlage = { id: string; name: string; bereich: WissenBereich; titel: string; inhalt: string };

export const WISSEN_VORLAGEN: WissenVorlage[] = [
  { id: "leer", name: "Leere Seite", bereich: "firma", titel: "", inhalt: "" },
  {
    id: "meeting", name: "Meeting-Protokoll", bereich: "besprechungen", titel: "Wochenmeeting",
    inhalt: "Datum · Uhrzeit · Teilnehmende\n## Stand\n- \n## Beschlüsse\n- \n## Aufgaben\n- [ ] \n## Nächstes Mal\n- ",
  },
  {
    id: "konzept", name: "Konzept", bereich: "produkt", titel: "Konzept: ",
    inhalt: "## Idee\nEin bis zwei Sätze.\n## Warum jetzt\n- \n## Offene Fragen\n- [ ] \n## Nächste Schritte\n- [ ] ",
  },
  {
    id: "checkliste", name: "Checkliste", bereich: "team", titel: "Checkliste: ",
    inhalt: "> Wofür ist die Liste, und wer geht sie durch?\n## Schritte\n- [ ] \n- [ ] \n- [ ] ",
  },
  {
    id: "entscheidung", name: "Entscheidung", bereich: "firma", titel: "Entscheidung: ",
    inhalt: "## Entscheidung\n\n## Warum\n- \n## Alternativen\n- \n## Wer und wann\n| Datum | Wer |\n| --- | --- |\n|  |  |",
  },
];
