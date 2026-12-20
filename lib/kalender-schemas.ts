import { z } from "zod";
import { ERINNERUNGEN, MAX_NOTIZ, MAX_TAGE, MAX_TEILNEHMER, MAX_TITEL, TERMIN_EBENEN, WIEDERHOLUNG, tageZwischen } from "@/lib/kalender-regeln";

/** Eingabe-Prüfungen für Server-Actions und API-Routen des Kalenders (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum angeben.").refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), "Dieses Datum gibt es nicht.");
const uhr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit angeben (z. B. 18:00).");
const erinnerung = z.number().int().refine((n) => (ERINNERUNGEN as readonly number[]).includes(n), "Diese Erinnerung gibt es nicht.");

export const bereichEingabe = z
  .object({ von: tag, bis: tag, mitSatz: z.boolean().optional() })
  .refine((e) => e.bis >= e.von, "Das Ende liegt vor dem Anfang.")
  .refine((e) => tageZwischen(e.von, e.bis) < MAX_TAGE, `Höchstens ${MAX_TAGE} Tage auf einmal.`);

/**
 * Ein Termin. Mit `ganztag` gelten `datum` bis `bisDatum` (eingeschlossen), sonst `datum` mit `start` und `ende`;
 * ein Termin über Mitternacht ist erlaubt (`bisDatum` gesetzt).
 */
export const terminEingabe = z
  .object({
    titel: z.string().trim().min(1, "Der Termin braucht einen Titel.").max(MAX_TITEL, `Höchstens ${MAX_TITEL} Zeichen.`),
    datum: tag,
    bisDatum: tag.nullish(),
    ganztag: z.boolean().default(false),
    start: uhr.nullish(),
    ende: uhr.nullish(),
    ebene: z.enum(TERMIN_EBENEN),
    wiederholung: z.enum(WIEDERHOLUNG).default("keine"),
    erinnerungMin: erinnerung.default(0),
    teilnehmer: z.array(id).max(MAX_TEILNEHMER, `Höchstens ${MAX_TEILNEHMER} Teilnehmer:innen.`).default([]),
    notiz: z.string().max(MAX_NOTIZ, `Höchstens ${MAX_NOTIZ} Zeichen.`).default(""),
  })
  .superRefine((e, ctx) => {
    const letzter = e.bisDatum ?? e.datum;
    if (letzter < e.datum) ctx.addIssue({ code: "custom", path: ["bisDatum"], message: "Das Ende liegt vor dem Anfang." });
    if (!e.ganztag) {
      if (!e.start) ctx.addIssue({ code: "custom", path: ["start"], message: "Bitte eine Startzeit angeben." });
      if (!e.ende) ctx.addIssue({ code: "custom", path: ["ende"], message: "Bitte eine Endzeit angeben." });
      if (e.start && e.ende && letzter === e.datum && e.ende <= e.start) ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende muss nach dem Start liegen." });
    }
  });
export type TerminEingabe = z.infer<typeof terminEingabe>;

export const terminAendernEingabe = z.object({ id, termin: terminEingabe });
export const idEingabe = z.object({ id });
export const notizEingabe = z.object({ id, notiz: z.string().max(MAX_NOTIZ, `Höchstens ${MAX_NOTIZ} Zeichen.`) });
export const aufgabeAusNotizEingabe = z.object({
  id,
  text: z.string().trim().min(1, "Wähle eine Zeile aus der Notiz.").max(200, "Höchstens 200 Zeichen."),
  zustaendigId: id.nullish(),
});
