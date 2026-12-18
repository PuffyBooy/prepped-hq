import { z } from "zod";
import { istPrio, istStatus, MAX_BESCHREIBUNG, MAX_KOMMENTAR, MAX_TITEL } from "@/lib/aufgaben-regeln";

/** Eingabe-Prüfungen für die Server-Actions der Aufgaben (alles Eingegebene wird am Server geprüft, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
const frist = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum angeben.").refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), "Dieses Datum gibt es nicht.");

export const idEingabe = z.object({ id });
export const statusEingabe = z.object({ id, status: z.string().refine(istStatus, "Diesen Status gibt es nicht.") });
export const kommentarEingabe = z.object({ id, text: z.string().trim().min(1, "Der Kommentar darf nicht leer sein.").max(MAX_KOMMENTAR, `Höchstens ${MAX_KOMMENTAR} Zeichen.`) });
export const projektEingabe = z.object({ name: z.string().max(80) });
export const kanalEingabe = z.object({ kanalId: id });
export const nachrichtenEingabe = z.object({ ids: z.array(id).max(100) });

export const anlegenEingabe = z.object({
  titel: z.string().max(MAX_TITEL * 2),
  zustaendigId: id.nullish(),
  projektId: id.nullish(),
  prio: z.string().refine(istPrio, "Diese Priorität gibt es nicht.").optional(),
  frist: frist.nullish(),
  status: z.string().refine(istStatus, "Diesen Status gibt es nicht.").optional(),
  elternId: id.nullish(),
});

/** Zeile „Neue Aufgabe anlegen“: der Rohtext, der Server liest @person, #projekt und „bis …“ selbst heraus */
export const zeileEingabe = z.object({ text: z.string().max(400), projektId: id.nullish() });

export const aendernEingabe = z.object({
  id,
  titel: z.string().max(MAX_TITEL * 2).optional(),
  beschreibung: z.string().max(MAX_BESCHREIBUNG * 2).optional(),
  zustaendigId: id.nullable().optional(),
  projektId: id.nullable().optional(),
  prio: z.string().refine(istPrio, "Diese Priorität gibt es nicht.").optional(),
  frist: frist.nullable().optional(),
});
