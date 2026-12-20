import { z } from "zod";
import { ANTRAG_ART, ANTRAG_STATUS, FRIST_ART, MAX_NOTIZ, MAX_TEXT, MAX_TITEL, MAX_UNTERLAGEN } from "@/lib/fristen-regeln";

/** Eingabe-Prüfungen für die Server-Actions von Förderungen & Fristen (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum angeben.").refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), "Dieses Datum gibt es nicht.");
const text = (max: number) => z.string().trim().max(max, `Höchstens ${max} Zeichen.`);
const erinnern = z.array(z.number().int().min(0).max(60)).max(5);

export const idEingabe = z.object({ id });

export const antragNeuEingabe = z.object({
  programm: text(MAX_TITEL).min(1, "Der Antrag braucht einen Namen."),
  stelle: text(MAX_TEXT).optional(),
  art: z.enum(ANTRAG_ART).optional(),
  status: z.enum(["idee", "in_arbeit"]).optional(),
  zustaendigId: id.nullish(),
  /** nächste Frist des Antrags (optional) */
  fristDatum: tag.nullish(),
  fristTitel: text(MAX_TITEL).optional(),
});

export const fristNeuEingabe = z.object({
  titel: text(MAX_TITEL).min(1, "Die Frist braucht einen Titel."),
  datum: tag,
  zustId: id.nullish(),
  erinnernTage: erinnern.optional(),
});

export const antragStatusEingabe = z.object({ id, status: z.enum(ANTRAG_STATUS) });

export const antragAendernEingabe = z.object({
  id,
  programm: text(MAX_TITEL).min(1, "Der Antrag braucht einen Namen.").optional(),
  stelle: text(MAX_TEXT).optional(),
  art: z.enum(ANTRAG_ART).optional(),
  betrag: text(MAX_TEXT).optional(),
  ergebnis: text(MAX_TEXT * 2).optional(),
  notizen: z.string().max(MAX_NOTIZ).optional(),
  zustaendigId: id.nullable().optional(),
  unterlagen: z.array(z.object({ t: text(MAX_TEXT).min(1, "Eine Unterlage braucht einen Namen."), ok: z.boolean() })).max(MAX_UNTERLAGEN, `Höchstens ${MAX_UNTERLAGEN} Unterlagen.`).optional(),
  /** null = Frist entfernen */
  fristDatum: tag.nullable().optional(),
  fristTitel: text(MAX_TITEL).min(1, "Bitte sag, was fällig ist.").optional(),
  erinnernTage: erinnern.optional(),
});

export const fristAendernEingabe = z.object({
  id,
  titel: text(MAX_TITEL).min(1, "Die Frist braucht einen Titel.").optional(),
  datum: tag.optional(),
  zustId: id.nullable().optional(),
  erinnernTage: erinnern.optional(),
  erledigt: z.boolean().optional(),
});

export const fristArtEingabe = z.enum(FRIST_ART);
