import type { Kanal, Kennzahlen, PostFormat, PostStatus } from "@/lib/social-regeln";
import type { PostZahlen } from "@/lib/social-zahlen-regeln";

/** Daten zwischen Server und Browser für Social Media (nur Typen, kein Server-Code) */

export type Sicht = "owner" | "social" | "extern";

export type PostZeile = {
  id: string;
  nummer: number;
  titel: string;
  format: PostFormat;
  status: PostStatus;
  /** ISO-Zeitpunkt, null = noch ohne Termin */
  geplantFuer: string | null;
  /** Wiener Tag und Uhrzeit des Termins */
  tag: string | null;
  uhr: string | null;
  kanaele: { kanal: Kanal; status: string }[];
  zustId: string | null;
  zustName: string | null;
  grafikVon: string | null;
  grafikName: string | null;
  aenderungText: string | null;
  /** Summe über alle Kanäle (nur veröffentlichte Posts, nie für Externe) */
  kennzahlen: Kennzahlen | null;
  /** Summen je Kanal (nur veröffentlichte Posts, nie für Externe) */
  kanalKennzahlen: { kanal: Kanal; kennzahlen: Kennzahlen }[];
};

/** Ein veröffentlichter Post mit den Zahlen aus Buffer (auch direkt in Buffer geplante Posts) */
export type BufferPostZeile = {
  bufferId: string;
  kanal: Kanal;
  /** Anfang des Textes */
  titel: string;
  /** Wiener Tag des Veröffentlichens */
  tag: string;
  zahlen: PostZahlen | null;
  /** Gehört zu einem Post im HQ (SM-…), sonst null */
  hqPostId: string | null;
  hqNummer: number | null;
};

export type IdeeZeile = { id: string; titel: string; quelle: string; autor: string | null; stimmen: number; gestimmt: boolean };

export type SocialDaten = {
  heute: string;
  sicht: Sicht;
  satz: string;
  posts: PostZeile[];
  /** Zahlen aus Buffer der letzten 60 Tage (leer für Externe) */
  bufferPosts: BufferPostZeile[];
  /** Stand der Zahlen (ISO) oder null, wenn noch nichts geholt wurde */
  zahlenStand: string | null;
  ideen: IdeeZeile[];
  personen: { id: string; name: string }[];
  grafikPersonen: { id: string; name: string }[];
  darfSchreiben: boolean;
  darfFreigeben: boolean;
  /** Die Person gibt eigene Posts selbst frei (vom Owner erlaubt, selbst nicht Owner): „Zur Freigabe schicken“ veröffentlicht dann gleich */
  freigabeDirekt: boolean;
  bufferVerbunden: boolean;
  /** Ergebnis des letzten Buffer-Abgleichs: Fehlertext oder null, am = Zeitpunkt (ISO); null = noch nie gelaufen */
  bufferZahlen: { fehler: string | null; am: string } | null;
  /** YouTube direkt (ohne Buffer): ist Google eingerichtet, ist der Kanal verbunden, wie heißt er */
  youtube: { eingerichtet: boolean; verbunden: boolean; kanalName: string; fehler: string | null };
  /** nur der Owner verbindet und trennt den YouTube-Kanal */
  darfYoutubeVerbinden: boolean;
  /** darf die Sicht „Ansehen als“ umschalten (nur Owner) */
  darfSichtWechseln: boolean;
};

export type PostDetail = {
  id: string;
  text: string;
  hashtags: string;
  aufgabe: { id: string; nummer: number } | null;
  kommentare: { id: string; autor: string | null; text: string; system: boolean; zeit: string }[];
  dateien: { id: string; name: string; mime: string; groesse: number; von: string | null; bild: boolean }[];
  kanalDetails: { kanal: Kanal; status: string; fehler: string | null; utm: string; kennzahlen: Kennzahlen | null }[];
  freigabeVon: string | null;
  freigabeAm: string | null;
  luecken: string[];
};
