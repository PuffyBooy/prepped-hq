import { z } from "zod";
import { istMeldungen, istReaktion, MAX_ANHAENGE, MAX_TEXT } from "@/lib/chat-regeln";

/** Eingabe-Prüfungen für die Server-Actions des Chats (alles Eingegebene wird am Server geprüft, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");

export const idEingabe = z.object({ id });
export const kanalEingabe = z.object({ kanalId: id });
export const verlaufEingabe = z.object({ kanalId: id, vor: z.string().datetime().nullish() });
export const threadEingabe = z.object({ id });
export const sendenEingabe = z.object({
  kanalId: id,
  text: z.string().max(MAX_TEXT, `Die Nachricht darf höchstens ${MAX_TEXT} Zeichen haben.`),
  elternId: id.nullish(),
  anhangIds: z.array(id).max(MAX_ANHAENGE, `Höchstens ${MAX_ANHAENGE} Dateien je Nachricht.`).default([]),
});
export const bearbeitenEingabe = z.object({ id, text: z.string().trim().min(1, "Die Nachricht darf nicht leer sein.").max(MAX_TEXT) });
export const reaktionEingabe = z.object({ id, zeichen: z.string().refine(istReaktion, "Diese Reaktion gibt es nicht.") });
export const kanalAnlegenEingabe = z.object({
  name: z.string().max(80),
  beschreibung: z.string().trim().max(200, "Die Beschreibung darf höchstens 200 Zeichen haben.").default(""),
  privat: z.boolean().default(false),
});
export const mitgliedEingabe = z.object({ kanalId: id, kontoId: id });
export const meldungenEingabe = z.object({ kanalId: id, meldungen: z.string().refine(istMeldungen, "Das gibt es nicht.") });
export const dmEingabe = z.object({ kontoIds: z.array(id).min(1, "Wähle mindestens eine Person.").max(8, "Höchstens 8 Personen.") });
export const archivEingabe = z.object({ kanalId: id, archiviert: z.boolean() });
export const sucheEingabe = z.object({ q: z.string().max(80) });
export const anEingabe = z.object({ id, an: z.boolean() });
export const geloestEingabe = z.object({ id, geloest: z.boolean() });
