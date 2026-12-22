import { z } from "zod";
import { BEREICHE } from "@/lib/rechte-regeln";

/** Zod für jede Eingabe an Server-Actions (CLAUDE.md, „Technik“). Text auf Deutsch, er wird in der Oberfläche gezeigt. */

export const MIN_PASSWORT = 12;
export const MAX_PASSWORT = 128;

const uuid = z.string().uuid("Ungültige Angabe.");
const mail = z.string().trim().toLowerCase().email("Bitte eine gültige E-Mail-Adresse eingeben.").max(200);

/** Datum aus <input type="date"> (JJJJ-MM-TT) → Ende dieses Tages in Wiener Zeit; leer = null */
const datumOptional = z
  .string()
  .trim()
  .optional()
  .transform((s) => (s ? s : null))
  .refine((s) => s === null || /^\d{4}-\d{2}-\d{2}$/.test(s), "Bitte ein Datum angeben.");

export const bereichListe = z.array(z.enum(BEREICHE)).max(BEREICHE.length);

export const einladungEingabe = z.object({
  mail,
  rolleId: uuid,
  bereiche: bereichListe.default([]),
  bis: datumOptional,
  /** gleich eine Adresse @prepped.at für die Person anlegen (nur der Teil vor dem @), leer = keine */
  postfachLokal: z.string().trim().toLowerCase().max(40).optional(),
  /** Einrichtung beim Annehmen: GitHub-Einladung und/oder Start-Aufgabe (lib/team/einrichtung.ts prüft die Werte) */
  einrichtung: z.object({ github: z.string().trim().max(60).optional(), repo: z.string().trim().max(80).optional(), vorlage: z.string().trim().max(20).optional() }).optional(),
});

export const kontoAusEinladung = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(2, "Bitte gib deinen Namen an.").max(80),
  passwort: z.string().min(MIN_PASSWORT, `Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`).max(MAX_PASSWORT),
  datenschutzGelesen: z.literal(true, { error: "Bitte bestätige die Datenschutzhinweise." }),
});

export const rolleWechseln = z.object({ kontoId: uuid, rolleId: uuid });
export const rechtSetzen = z.object({ rolleId: uuid, bereich: z.enum(BEREICHE), stufe: z.enum(["voll", "lesen", "keins"]) });
export const rolleAnlegen = z.object({ name: z.string().trim().min(2, "Bitte einen Namen angeben.").max(40), /** Start wie diese Rolle (leer = wie „Nur lesen“) */ vorlageId: uuid.optional() });
export const rolleUmbenennen = z.object({ rolleId: uuid, name: z.string().trim().min(2, "Bitte einen Namen angeben.").max(40) });
export const rolleLoeschen = z.object({ rolleId: uuid });
/** Mehrere Bereiche einer Rolle auf einmal setzen (z. B. eine ganze Gruppe) */
export const rechteGruppeSetzen = z.object({ rolleId: uuid, bereiche: z.array(z.enum(BEREICHE)).min(1).max(BEREICHE.length), stufe: z.enum(["voll", "lesen", "keins"]) });

export const zugangEingabe = z.object({
  dienst: z.string().trim().min(2).max(80),
  beschreibung: z.string().trim().max(200).optional().transform((s) => s || null),
  kontoId: uuid,
  besitzerId: uuid.nullable().optional().transform((s) => s ?? null),
  rolleDort: z.enum(["Admin", "Bearbeiten", "Lesen"]),
  verwaltetIn: z.string().trim().max(200).optional().transform((s) => s || null),
  bis: datumOptional,
});

export const einstellungenEingabe = z.object({
  firmenname: z.string().trim().min(1, "Bitte einen Firmennamen angeben.").max(80),
  zeitzone: z.string().trim().refine((z) => {
    try {
      new Intl.DateTimeFormat("de-AT", { timeZone: z });
      return true;
    } catch {
      return false;
    }
  }, "Unbekannte Zeitzone."),
  arbeitszeitVon: z.string().regex(/^\d{2}:\d{2}$/),
  arbeitszeitBis: z.string().regex(/^\d{2}:\d{2}$/),
});

export const protokollFilter = z.object({
  suche: z.string().trim().max(100).optional(),
  art: z.string().trim().max(30).optional(),
});

export const idEingabe = z.object({ id: uuid });

/** Erste Fehlermeldung eines Zod-Ergebnisses (für die Oberfläche) */
export function ersteFehlermeldung(fehler: z.ZodError): string {
  return fehler.issues[0]?.message ?? "Bitte prüfe deine Eingabe.";
}

/** „2027-01-31“ → Ende dieses Tages (23:59:59) in Wiener Zeit. Mit Sommerzeit-Versatz, daher über Intl berechnet. */
export function datumZuEndeDesTages(datum: string, zeitzone = "Europe/Vienna"): Date {
  const [j, m, t] = datum.split("-").map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(j, m - 1, t, 23, 59, 59));
  const teile = new Intl.DateTimeFormat("en-US", { timeZone: zeitzone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(utc);
  const wert = (n: string) => Number(teile.find((x) => x.type === n)?.value);
  const alsWien = Date.UTC(wert("year"), wert("month") - 1, wert("day"), wert("hour"), wert("minute"), wert("second"));
  return new Date(utc.getTime() - (alsWien - utc.getTime()));
}
