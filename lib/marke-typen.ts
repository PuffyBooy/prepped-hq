import type { Lizenz } from "@/lib/social-regeln";
import type { PostFormat } from "@/lib/social-regeln";

export type MarkeDateiZeile = {
  id: string; motiv: string; name: string; art: "foto" | "video"; kanal: string; lizenz: Lizenz; freigabe: "wartet" | "freigegeben";
  von: string | null; vonMir: boolean; erstelltAm: string; mime: string; groesse: number;
  stil: string; thema: string; stimme: string; skript: string; videoStatus: "bereit" | "verwendet" | "archiv"; verwendetAm: string | null; dateiGeloescht: boolean;
};
export type VorlageZeile = { id: string; name: string; format: string; hinweis: string; link: string; postFormat: PostFormat };
export type MarkeDaten = {
  satz: string;
  dateien: MarkeDateiZeile[];
  vorlagen: VorlageZeile[];
  hashtags: string;
  darfSchreiben: boolean;
  darfFreigeben: boolean;
  /** darf den Marken-Ordner nur lesen/hochladen (extern): sieht keine „nur intern“-Dateien */
  extern: boolean;
  darfWissen: boolean;
  darfSocial: boolean;
};
