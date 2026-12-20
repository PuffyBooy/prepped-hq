import type { Ebene, Wiederholung } from "@/lib/kalender-regeln";

/** Daten, die zwischen Server und Browser beim Kalender hin- und hergehen (nur Typen). Tage „2026-12-16“, Zeiten als ISO. */

export type KalenderPerson = { id: string; name: string; farbe: string };

export type KalenderEintrag = {
  /** eindeutig je Vorkommen: „<id>@<Start>“ */
  schluessel: string;
  /** Id des Termins; bei abgeleiteten Einträgen „aufgabe:<id>“ oder „frist:<id>“ */
  id: string;
  quelle: "hq" | "google" | "aufgabe" | "frist" | "social";
  ebene: Ebene;
  titel: string;
  ganztag: boolean;
  /** erster und letzter Tag (Wiener Zeit, beide eingeschlossen) */
  tagVon: string;
  tagBis: string;
  /** erster und letzter Tag der ganzen Serie (bei Wiederholungen der Tag des ersten Vorkommens), für „Bearbeiten“ */
  serieTagVon: string;
  serieTagBis: string;
  start: string;
  ende: string;
  startUhr: string;
  endeUhr: string;
  wiederholung: Wiederholung;
  erinnerungMin: number;
  notiz: string;
  teilnehmer: KalenderPerson[];
  erstellerName: string | null;
  /** Google-Termin einer anderen Person: nur „Beschäftigt“, nichts weiter */
  beschaeftigt: boolean;
  /** Google-Termin: Name der Person, der der Kalender gehört */
  googleBesitzer: string | null;
  darfAendern: boolean;
  /** Überschneidet sich mit der Schulzeit einer beteiligten Person (Warnung) */
  schule: boolean;
  /** Seite, auf der der Eintrag zu finden ist (Aufgabe, Frist, Social-Post) */
  link: string | null;
};

export type GoogleStatus = {
  /** GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET und der Verschlüsselungsschlüssel sind gesetzt */
  eingerichtet: boolean;
  verbunden: boolean;
  mail: string | null;
  letzterSync: string | null;
  fehler: string | null;
};

export type KalenderDaten = {
  heute: string;
  von: string;
  bis: string;
  eintraege: KalenderEintrag[];
  /** Personen für „Teilnehmer“ (Konten mit Recht „Kalender“) */
  personen: KalenderPerson[];
  /** Konten, deren Schulzeit grau hinterlegt ist (Owner) */
  schulePersonen: KalenderPerson[];
  ich: string;
  darfSchreiben: boolean;
  /** darf Aufgaben anlegen (für „Aufgabe aus Notiz“) */
  darfAufgabe: boolean;
  google: GoogleStatus;
  /** Satz unter der Überschrift (nur beim ersten Laden gefüllt) */
  satz: string;
};
