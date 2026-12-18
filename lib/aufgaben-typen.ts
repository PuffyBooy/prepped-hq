import type { Prio, Status } from "@/lib/aufgaben-regeln";

/** Daten, die zwischen Server und Browser bei den Aufgaben hin- und hergehen (nur Typen). Zeiten als ISO-Text, Fristen als „2026-12-16“. */

export type AufgabeKarte = {
  id: string;
  nummer: number;
  titel: string;
  status: Status;
  prio: Prio;
  frist: string | null;
  zustaendigId: string | null;
  zustaendigName: string | null;
  zustaendigFarbe: string | null;
  projektId: string | null;
  projektName: string | null;
  kommentare: number;
  unterGesamt: number;
  unterFertig: number;
  /** „Neu für dich“: mir zugewiesen oder geändert, von jemand anderem, und noch nicht angesehen */
  neu: boolean;
  letzteAenderung: string;
  geaendertVonName: string | null;
};

export type PersonAuswahl = { id: string; name: string; farbe: string; extern: boolean };
export type ProjektZeile = { id: string; name: string; offen: number };

export type ListeDaten = {
  heute: string;
  ich: string;
  aufgaben: AufgabeKarte[];
  projekte: ProjektZeile[];
  personen: PersonAuswahl[];
  /** darf anlegen, Felder ändern, Projekte verwalten (Recht „Aufgaben“ voll, nicht extern) */
  darfAendern: boolean;
  /** darf Status ändern und kommentieren */
  darfSchreiben: boolean;
};

export type VerlaufEintrag = { id: string; autorName: string | null; autorFarbe: string | null; text: string; system: boolean; am: string };

export type HerkunftChat = {
  kanalId: string;
  /** null, wenn die Person den Kanal nicht sehen darf (privat): dann steht kein Name und kein Link da */
  kanalName: string | null;
  nachrichtId: string;
  elternId: string | null;
  darfOeffnen: boolean;
};

export type AufgabeDetail = AufgabeKarte & {
  beschreibung: string;
  quelle: string;
  herkunft: HerkunftChat | null;
  erstelltVonName: string | null;
  erstelltAm: string;
  unter: { id: string; nummer: number; titel: string; status: Status }[];
  verlauf: VerlaufEintrag[];
  darfAendern: boolean;
  darfSchreiben: boolean;
  /** Unteraufgaben haben keine eigenen Unteraufgaben */
  istUnteraufgabe: boolean;
};

export type AufgabeSuchTreffer = { id: string; nummer: number; titel: string; status: Status };
