import type { RelBereich } from "@/lib/releases-regeln";

/** Was die Seite „Releases“ vom Server bekommt (nur Daten, die im Browser gezeigt werden dürfen) */
export type ReleaseZeile = {
  id: string;
  art: "pr" | "tag";
  nummer: number | null;
  titel: string;
  githubText: string;
  url: string | null;
  gemergtAm: string;
  bereich: RelBereich;
  text: string;
  textBearbeitet: boolean;
  oeffentlich: boolean;
  gepostetChatAm: string | null;
  socialPost: { id: string; nummer: number } | null;
  beispiel: boolean;
};

export type ReleaseDaten = {
  heute: string;
  satz: string;
  eintraege: ReleaseZeile[];
  githubVerbunden: boolean;
  /** Wann zuletzt bei GitHub geprüft wurde (ISO) und ob das gut ging */
  geprueftAm: string | null;
  pruefFehler: string | null;
  /** Releases ändern, posten (Recht „Releases“ voll) */
  darfSchreiben: boolean;
  /** Social-Entwurf anlegen (zusätzlich Recht „Social Media“ voll) */
  darfSocial: boolean;
  /** #releases gibt es und ist nicht archiviert, und die Person darf im Chat schreiben */
  darfChat: boolean;
};
