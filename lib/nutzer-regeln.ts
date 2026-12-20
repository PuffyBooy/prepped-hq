import type { KontoZeile } from "@/lib/prepped-vertrag";

/** Beschriftungen für Prepped-Nutzer (Anzeige) */
export const ROLLE_NAME: Record<KontoZeile["rolle"], string> = { schueler: "Schüler:in", lehrkraft: "Lehrkraft", schul_admin: "Schul-Admin" };
export const ALTER_NAME: Record<KontoZeile["altersgruppe"], string> = { u14: "unter 14", ab14: "14+", ab18: "18+" };
export const KONTO_STATUS_NAME: Record<KontoZeile["status"], string> = { aktiv: "aktiv", gesperrt: "gesperrt", loeschung_angefragt: "Löschung angefragt", geloescht: "gelöscht" };
export const SORTIERUNG_NAME: Record<string, string> = { zuletzt: "Zuletzt aktiv", neu: "Neueste zuerst", name: "Name" };
export const DS_ART_NAME: Record<string, string> = { auskunft: "Auskunft", export: "Export", loeschung: "Löschung", berichtigung: "Berichtigung" };
export const DS_STATUS_NAME: Record<string, string> = { offen: "offen", in_arbeit: "in Arbeit", erledigt: "erledigt" };

export function kontenSatz(offeneAnfragen: number | null, gesamt: number | null): string {
  if (gesamt === null) return "Hier suchst du Konten und bearbeitest Datenschutz-Anfragen.";
  const ds = offeneAnfragen ? ` ${offeneAnfragen} Datenschutz-${offeneAnfragen === 1 ? "Anfrage ist" : "Anfragen sind"} offen.` : "";
  return `${gesamt.toLocaleString("de-AT")} Konten in Prepped.${ds}`;
}
