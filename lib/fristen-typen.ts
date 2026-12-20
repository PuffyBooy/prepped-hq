import type { Unterlage } from "@/lib/db/schema-fristen";
import type { AntragArt, AntragStatus, FristArt } from "@/lib/fristen-regeln";

/** Daten, die zwischen Server und Browser bei Förderungen & Fristen hin- und hergehen (nur Typen). Tage als „2026-12-16“. */

export type FristZeile = {
  id: string;
  titel: string;
  datum: string;
  art: FristArt;
  zustId: string | null;
  zustName: string | null;
  erinnernTage: number[];
  erledigt: boolean;
  /** der Antrag, zu dem die Frist gehört (falls einer) */
  antragId: string | null;
  antragName: string | null;
};

export type AntragZeile = {
  id: string;
  stelle: string;
  programm: string;
  art: AntragArt;
  betrag: string;
  status: AntragStatus;
  zustaendigId: string | null;
  zustaendigName: string | null;
  fristId: string | null;
  /** „Was ist fällig“ der nächsten Frist */
  fristTitel: string | null;
  fristDatum: string | null;
  fristErledigt: boolean;
  erinnernTage: number[];
  unterlagen: Unterlage[];
  notizen: string;
  ergebnis: string;
};

export type PersonFrist = { id: string; name: string };

export type SeitenDaten = {
  heute: string;
  /** offene Fristen der nächsten 90 Tage plus überfällige offene */
  fristen: FristZeile[];
  antraege: AntragZeile[];
  personen: PersonFrist[];
  ich: string;
  darfSchreiben: boolean;
};
