import { z } from "zod";
import { ABSCHNITTE, VERSAND_ARTEN } from "@/lib/bericht-regeln";

/** Eingabe-Prüfungen für den Wochenbericht (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
export const MAX_BERICHT_KOMMENTAR = 2000;

export const berichtIdEingabe = z.object({ id });
export const berichtKommentarEingabe = z.object({ id, kommentar: z.string().trim().max(MAX_BERICHT_KOMMENTAR, `Höchstens ${MAX_BERICHT_KOMMENTAR} Zeichen.`) });
export const berichtAbschnittEingabe = z.object({ id, abschnitt: z.enum(ABSCHNITTE), sichtbar: z.boolean() });
/** Senden nach außen (Mail, Chat) gibt es nur mit ausdrücklicher Bestätigung: `bestaetigt` muss genau `true` sein */
export const berichtSendenEingabe = z.object({ id, bestaetigt: z.literal(true, { error: "Bitte bestätige das Senden." }) });
export const berichtEinstellungenEingabe = z.object({
  versand: z.enum(VERSAND_ARTEN),
  empfaengerIds: z.array(id).max(100),
  abschnitte: z.array(z.enum(ABSCHNITTE)).max(ABSCHNITTE.length),
});

// ---- Form der gespeicherten Daten (`wochenbericht.zahlen_json`): wird beim Lesen geprüft, nicht blind vertraut ----
const n = z.number().finite();
const kennzahlen = z.object({ reichweite: n, saves: n, shares: n, klicks: n, registrierungen: n });
export const berichtDatenSchema = z.object({
  version: z.literal(1),
  von: z.string(),
  bis: z.string(),
  zahlen: z.object({
    stand: z.string(), beispiel: z.boolean(), veraltet: z.boolean(), neueKonten: n, kontenGesamt: n, aktivWoche: n, northStar: n, northStarVorwoche: n.nullable(),
    lernseiten: n, kiKosten: n, kiJeAktiv: n.nullable(), fehlerrate: n.nullable(), offeneSchulAnfragen: n,
  }).nullable(),
  zahlenHinweis: z.string().nullable(),
  aufgaben: z.object({ erledigt: n, neu: n, offen: n, ueberfaellig: n, imReview: n, erledigtListe: z.array(z.object({ nummer: n, titel: z.string() })) }),
  social: z.object({ veroeffentlicht: z.array(z.object({ titel: z.string(), kanaele: z.array(z.string()) })), kennzahlen, geplantNaechste7: n, wartetAufFreigabe: n, entwuerfe: n }),
  postfach: z.object({ offen: n, wartet: n, ohneZustaendige: n, neu: n, erledigt: n }),
  fristen: z.object({ ueberfaellig: n, naechste: z.array(z.object({ titel: z.string(), datum: z.string(), zustaendig: z.string().nullable() })) }),
  releases: z.object({ gesamt: n, fuerNutzer: n, liste: z.array(z.object({ text: z.string(), bereich: z.string() })) }),
});
