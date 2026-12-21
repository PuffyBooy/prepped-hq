import "server-only";
import { db } from "@/lib/db";
import { kiAktion } from "@/lib/db/schema";
import { protokolliere, type Akteur } from "@/lib/protokoll";
import type { KiArt } from "./regeln";

/**
 * JEDER Aufruf einer KI wird festgehalten (docs/ARCHITEKTUR.md: „Jede Aktion in `ki_aktion` und im Protokoll“): in `ki_aktion`
 * (Seite „KI verbinden“, Tab Protokoll) und im allgemeinen Protokoll des HQ. Der Text nennt nie Inhalte aus Mails, Chats oder
 * Aufgaben, nur was getan wurde und worauf es sich bezieht (Nummer, Titel einer Aufgabe, die die Person ohnehin sieht).
 */

export type AktionStatus = "gelesen" | "offen" | "bestaetigt" | "abgelehnt" | "abgewiesen" | "fehler" | "erledigt" | "zurueckgesetzt";

export type AktionEingabe = {
  verbindungId: string | null;
  kontoId: string;
  akteur: Akteur;
  ki: KiArt;
  kiName: string;
  werkzeug: string;
  bereich: string;
  art: "lesen" | "entwurf" | "schreiben";
  was: string;
  ziel?: string;
  status: AktionStatus;
  payload?: unknown;
};

export async function aktionSchreiben(e: AktionEingabe): Promise<string> {
  const [neu] = await db()
    .insert(kiAktion)
    .values({
      verbindungId: e.verbindungId, kontoId: e.kontoId, ki: e.ki, werkzeug: e.werkzeug, bereich: e.bereich, art: e.art,
      was: e.was.slice(0, 300), ziel: (e.ziel ?? "").slice(0, 200), status: e.status,
      brauchtBestaetigung: e.art === "entwurf", payloadJson: e.payload === undefined ? null : JSON.stringify(e.payload),
    })
    .returning({ id: kiAktion.id });
  await protokolliere(e.akteur, `KI (${e.kiName}): ${e.was}`.slice(0, 300), (e.ziel ?? e.werkzeug).slice(0, 200), "ki");
  return neu?.id ?? "";
}
