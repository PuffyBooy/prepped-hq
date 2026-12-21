import type { Abschnitt, AbschnittId, BerichtDaten, VersandArt } from "@/lib/bericht-regeln";

export type BerichtStatus = "entwurf" | "geprueft" | "gesendet";

export type BerichtListe = { id: string; titel: string; kw: number; jahr: number; status: BerichtStatus; beispiel: boolean };

export type BerichtDetail = {
  id: string;
  titel: string;
  status: BerichtStatus;
  von: string;
  bis: string;
  erstelltAm: string;
  kommentar: string;
  ausgeblendet: AbschnittId[];
  abschnitte: Abschnitt[];
  kurz: string[];
  /** Der ganze Bericht als Text zum Kopieren */
  markdown: string;
  geprueftAm: string | null;
  mailAm: string | null;
  mailAnzahl: number;
  chatAm: string | null;
  beispiel: boolean;
  daten: BerichtDaten;
};

export type BerichtEinstellungen = { versand: VersandArt; empfaengerIds: string[] | null; abschnitte: AbschnittId[] };

export type BerichtPerson = { id: string; name: string };

export type BerichtSeitenDaten = {
  satz: string;
  berichte: BerichtListe[];
  aktuell: BerichtDetail | null;
  /** Ändern (Kommentar, Abschnitte, Einstellungen, Entwurf erstellen): Recht „Wochenbericht“ voll */
  darfSchreiben: boolean;
  /** Prüfen und Senden (Mail, #general): nur der Owner */
  darfSenden: boolean;
  mailVerbunden: boolean;
  generalDa: boolean;
  /** nur mit darfSchreiben */
  einstellungen: BerichtEinstellungen | null;
  personen: BerichtPerson[];
  empfaengerZahl: number;
};
