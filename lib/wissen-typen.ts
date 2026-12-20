import type { Block, Sichtbarkeit } from "@/lib/wissen-regeln";

export type SeitenEintrag = { id: string; titel: string; pfad: string; bereich: string; sicht: Sichtbarkeit; favorit: boolean };

export type SeitenDetail = {
  id: string;
  titel: string;
  pfad: string;
  bereich: string;
  sicht: Sichtbarkeit;
  inhaltMd: string;
  autor: string | null;
  geaendertAm: string;
  geaendertVon: string | null;
  versionen: { nr: number; autor: string | null; zeit: string; hinweis: string }[];
  kommentare: { id: string; autor: string | null; text: string; zeit: string }[];
  /** Seiten, die diese Seite verlinken (nur sichtbare) */
  rueckverweise: { id: string; titel: string; pfad: string }[];
  /** Titel (klein) → Seite, für [[Verknüpfungen]] auf sichtbare Seiten */
  aufloesung: Record<string, { id: string; titel: string; pfad: string }>;
  bloecke: Block[];
  darfBearbeiten: boolean;
  darfSichtbarkeit: boolean;
  darfKommentieren: boolean;
};

export type WissenDaten = {
  seiten: SeitenEintrag[];
  aktiv: SeitenDetail | null;
  /** Treffer der Suche (leer ohne Suche) */
  suche: string;
  treffer: SeitenEintrag[];
  darfSchreiben: boolean;
  darfSichtbarkeit: boolean;
  satz: string;
};
