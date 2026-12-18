import type { Meldungen } from "@/lib/chat-regeln";

/** Daten, die zwischen Server und Browser im Chat hin- und hergehen (nur Typen, keine Logik). Zeiten als ISO-Text. */

export type KanalZeile = {
  id: string;
  art: "kanal" | "dm";
  /** bei Direktnachrichten die Namen der anderen */
  name: string;
  beschreibung: string;
  privat: boolean;
  archiviert: boolean;
  ungelesen: number;
  meldungen: Meldungen;
  /** darf Mitglieder entfernen und archivieren */
  verwalten: boolean;
  /** darf hier schreiben (Mitglied, nicht archiviert, Recht „Chat“ voll) */
  schreiben: boolean;
};

export type KanalImBrowser = { id: string; name: string; beschreibung: string; mitglieder: number; dabei: boolean; archiviert: boolean };

export type PersonDaten = { id: string; name: string; farbe: string; rolle: string };

export type AnhangDaten = { id: string; name: string; groesse: number; bild: boolean };

export type NachrichtDaten = {
  id: string;
  kanalId: string;
  autorId: string;
  autorName: string;
  autorFarbe: string;
  /** bei gelöschten Nachrichten leer */
  text: string;
  erstelltAm: string;
  bearbeitet: boolean;
  geloescht: boolean;
  angeheftet: boolean;
  geloest: boolean;
  elternId: string | null;
  antworten: number;
  letzteAntwort: string | null;
  reaktionen: { zeichen: string; n: number; ich: boolean }[];
  anhaenge: AnhangDaten[];
  gespeichert: boolean;
};

/** Die Aufgabe, die aus einer Nachricht entstanden ist (Entwurf B: „PRE-141 · Review“ an der Nachricht) */
export type AufgabeAnNachricht = { id: string; nummer: number; status: string };

export type VerlaufDaten = { nachrichten: NachrichtDaten[]; mehr: boolean };
export type ThreadDaten = { eltern: NachrichtDaten; antworten: NachrichtDaten[] };

export type KanalDetails = {
  mitglieder: PersonDaten[];
  angeheftet: NachrichtDaten[];
  dateien: (AnhangDaten & { von: string; am: string })[];
  /** Personen, die man hinzufügen könnte (nur wer verwalten darf bekommt die Liste) */
  hinzufuegbar: PersonDaten[];
};

export type ChatSuchTreffer = {
  nachrichtId: string;
  elternId: string | null;
  kanalId: string;
  kanalName: string;
  autor: string;
  text: string;
  am: string;
};
