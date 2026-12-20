import { z } from "zod";
import { ADRESS_ARTEN, KATEGORIEN, MAX_NOTIZ, MAX_TEXT, PRIOS, STATUS } from "@/lib/postfach-regeln";
import { MAX_PASSWORT } from "@/lib/team-schemas";

/** Eingabe-Prüfungen für die Server-Actions des Postfachs (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
const text = (max: number) => z.string().trim().max(max, `Höchstens ${max} Zeichen.`);

export const idEingabe = z.object({ id });

export const aendernEingabe = z.object({
  id,
  status: z.enum(STATUS).optional(),
  prio: z.enum(PRIOS).optional(),
  kategorie: z.enum(KATEGORIEN.map((k) => k.id) as [string, ...string[]]).optional(),
  zustId: id.nullable().optional(),
});

export const sammelEingabe = z.object({
  ids: z.array(id).min(1, "Bitte mindestens ein Gespräch auswählen.").max(100),
  status: z.literal("erledigt").optional(),
  zustId: id.nullable().optional(),
}).refine((e) => e.status !== undefined || e.zustId !== undefined, "Bitte etwas auswählen.");

export const notizEingabe = z.object({ id, text: text(MAX_NOTIZ).min(1, "Die Notiz darf nicht leer sein.") });
export const antwortEingabe = z.object({ id, text: text(MAX_TEXT).min(1, "Die Antwort darf nicht leer sein.") });

export const aufgabeEingabe = z.object({
  id,
  art: z.enum(["aufgabe", "bug", "idee"]),
  titel: text(160).min(1, "Die Aufgabe braucht einen Titel."),
  zustaendigId: id.nullish(),
});

const lokal = z.string().trim().toLowerCase().min(1, "Bitte den Teil vor dem @ angeben.").max(40, "Höchstens 40 Zeichen.");
const signatur = z.object({ name: text(80), rolle: text(80), telefon: text(30) });

export const adresseNeuEingabe = z.object({
  lokal,
  art: z.enum(ADRESS_ARTEN),
  personIds: z.array(id).max(20).default([]),
  ziel: lokal.optional(),
  signatur: signatur.optional(),
});

export const signaturNeuEingabe = z.object({ id, ...signatur.shape });
export const zugriffEingabe = z.object({ id, personIds: z.array(id).max(20) });
export const signaturHolenEingabe = z.object({ id, variante: z.enum(["gross", "kompakt"]) });

export const einrichtungEingabe = z.object({ token: z.string().min(20).max(200), passwort: z.string().min(1, "Bitte ein Passwort eingeben.").max(MAX_PASSWORT) });

export const vorlageEingabe = z.object({ titel: text(80).min(1, "Die Vorlage braucht einen Titel."), text: text(MAX_TEXT).min(1, "Die Vorlage braucht einen Text.") });
export const vorlageAendernEingabe = z.object({ id, ...vorlageEingabe.shape });
