import type { KiArt, KiStufe, WerDarf } from "@/lib/ki/regeln";

/** Daten zwischen Server und Browser für „KI verbinden“ (nur Typen, kein Server-Code) */

export type VerbindungZeile = { id: string; ki: KiArt; name: string; seit: string; zuletzt: string | null; letzteAktion: string | null; gesperrt: boolean; pausiert: string | null };

export type EntwurfZeile = { id: string; person: string; ki: KiArt; was: string; ziel: string; inhalt: string; zeit: string; eigener: boolean };

export type RechteZeile = { bereich: string; name: string; lesenInfo: string; entwurfInfo: string; gibtEntwurf: boolean; kannLesen: boolean; kannEntwurf: boolean; lesenAn: boolean; entwurfAn: boolean };

export type AktionZeile = { id: string; zeit: string; kontoId: string; person: string; ki: KiArt; werkzeug: string; was: string; ziel: string; status: string; art: string; braucht: boolean; rueckgaengig: boolean };

export type AutoZeile = { werkzeug: string; name: string; info: string; stufe: "auto" | "fragen" | "aus"; moeglich: boolean; nurFragen: boolean; eigenwahl: boolean };

export type TeamZeile = { kontoId: string; name: string; farbe: string; rolle: string; status: "verbunden" | "nicht verbunden" | "entzogen" | "nicht erlaubt" | "pausiert"; kis: string[]; zuletzt: string | null; aktionenWoche: number; ich: boolean };

export type RolleZeile = { id: string; name: string; zellen: Record<string, { stufe: KiStufe; max: KiStufe }> };

export type OwnerDaten = { wer: WerDarf; erlaubt: KiArt[]; team: TeamZeile[]; rollen: RolleZeile[]; protokoll: AktionZeile[]; offeneInsgesamt: number };

export type KiSeitenDaten = {
  url: string;
  befehl: string;
  satz: string;
  istOwner: boolean;
  verbindenVerboten: string | null;
  meine: VerbindungZeile[];
  offen: EntwurfZeile[];
  rechte: RechteZeile[];
  meinProtokoll: AktionZeile[];
  auto: AutoZeile[];
  pause: boolean;
  owner: OwnerDaten | null;
};
