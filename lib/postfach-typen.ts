import type { AdressArt, GespraechStatus, Kategorie, Prio, Quelle } from "@/lib/postfach-regeln";
import type { Verknuepfung } from "@/lib/db/schema-postfach";

/** Daten, die vom Server an die Postfach-Seite gehen (reines JSON, keine Datum-Objekte). Adressen sind in Listen schon gekürzt. */

export type PersonAuswahl = { id: string; name: string };

export type GespraechZeile = {
  id: string;
  quelle: Quelle;
  /** z. B. „support@prepped.at“ (leer bei Quelle Prepped) */
  adresse: string | null;
  adresseId: string | null;
  betreff: string;
  /** gekürzte Adresse, z. B. m•••@gmx.at */
  vonKurz: string;
  vonName: string;
  vorschau: string;
  kategorie: Kategorie;
  prio: Prio;
  status: GespraechStatus;
  zustId: string | null;
  zustName: string | null;
  wartetStunden: number;
  letzterEingangAm: string;
  verknuepft: Verknuepfung[];
};

export type NachrichtZeile = {
  id: string;
  richtung: "ein" | "aus" | "intern";
  wer: string;
  /** Adresse nur gekürzt, außer bei eigenen Adressen */
  werAdresse: string;
  text: string;
  zeit: string;
};

export type GespraechDetail = GespraechZeile & {
  nachrichten: NachrichtZeile[];
  /** an wen eine Antwort geht (volle Adresse, nur für Antwort-Knopf sichtbar im Formular, nicht in Listen) */
  antwortAn: string | null;
  kannAntworten: boolean;
  hatSignatur: boolean;
  preppedKontoRef: string | null;
};

export type AdresseZeile = {
  id: string;
  adresse: string;
  art: AdressArt;
  zugriff: PersonAuswahl[];
  signatur: string;
  status: "aktiv" | "einladung" | "deaktiviert" | "fehler";
  fehler: string | null;
  speicherMb: number | null;
  weiterleitung: string | null;
  zuletztAbgeholt: string | null;
  mitSignatur: boolean;
  /** für „Signatur neu erzeugen“ */
  signaturDaten: { vorlage: "persoenlich" | "team"; name: string; rolle: string; telefon: string } | null;
};

export type VorlageZeile = { id: string; titel: string; text: string };

export type ProtokollZeile = { id: string; zeit: string; wer: string; was: string };

export type SystemZustand = { stalwart: boolean; stalwartFehlt: string | null; brevoApi: boolean; brevoSmtp: boolean; letzteAbholung: string | null };

export type SeitenDaten = {
  ich: string;
  darfSchreiben: boolean;
  darfVerwalten: boolean;
  jetzt: string;
  gespraeche: GespraechZeile[];
  /** Adressen, die diese Person im Eingang sehen darf (für Filter) */
  eingangAdressen: { id: string; adresse: string }[];
  personen: PersonAuswahl[];
  vorlagen: VorlageZeile[];
  /** nur für Owner/Admin gefüllt */
  adressen: AdresseZeile[];
  verwaltungPersonen: (PersonAuswahl & { mail: string })[];
  protokoll: ProtokollZeile[];
  system: SystemZustand;
  preppedHinweis: string;
};
