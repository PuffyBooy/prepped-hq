import { z } from "zod";
import {
  FORMATE, KANAELE, LIZENZEN, MAX_SKRIPT, MAX_VIDEO_FELD, VIDEO_STATUS, MARKE_ARTEN, MARKE_KANAELE, MAX_HASHTAGS, MAX_IDEE, MAX_KOMMENTAR, MAX_MOTIV, MAX_TEXT, MAX_TITEL,
} from "@/lib/social-regeln";

/** Eingabe-Prüfungen für Social Media und Marken-Ordner (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");
const text = (max: number) => z.string().trim().max(max, `Höchstens ${max} Zeichen.`);
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum angeben.").refine((s) => { const d = new Date(`${s}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s); }, "Dieses Datum gibt es nicht.");
const uhr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit wie 18:00 angeben.");
const kanaele = z.array(z.enum(KANAELE)).max(KANAELE.length);

export const idEingabe = z.object({ id });

export const postNeuEingabe = z.object({
  titel: text(MAX_TITEL).min(1, "Der Post braucht einen Titel."),
  format: z.enum(FORMATE).default("reel"),
  datum: tag.nullish(),
  uhr: uhr.nullish(),
  kanaele: kanaele.default([]),
  text: text(MAX_TEXT).optional(),
  hashtags: text(MAX_HASHTAGS).optional(),
  zustId: id.nullish(),
});

export const postAendernEingabe = z.object({
  id,
  titel: text(MAX_TITEL).min(1, "Der Post braucht einen Titel.").optional(),
  format: z.enum(FORMATE).optional(),
  datum: tag.nullable().optional(),
  uhr: uhr.nullable().optional(),
  kanaele: kanaele.optional(),
  text: text(MAX_TEXT).optional(),
  hashtags: text(MAX_HASHTAGS).optional(),
  zustId: id.nullable().optional(),
});

/** Wochenplan: einen Post auf einen anderen Tag und/oder Kanal ziehen (die Uhrzeit bleibt) */
export const postVerschiebenEingabe = z.object({ id, von: z.enum(KANAELE), nach: z.enum(KANAELE), datum: tag });

export const aenderungEingabe = z.object({ id, text: text(MAX_KOMMENTAR).min(5, "Schreib kurz, was geändert werden soll (mindestens 5 Zeichen).") });
export const kommentarEingabe = z.object({ id, text: text(MAX_KOMMENTAR).min(1, "Der Kommentar ist leer.") });
export const grafikAuftragEingabe = z.object({ id, kontoId: id.nullable() });
export const aufgabeEingabe = z.object({ id });

export const ideeNeuEingabe = z.object({ titel: text(MAX_IDEE).min(3, "Beschreibe die Idee in einem Satz."), quelle: text(100).optional() });
const zahl = z.number().int("Bitte ganze Zahlen.").min(0, "Keine negativen Zahlen.").max(1_000_000_000);
export const kennzahlenEingabe = z.object({ id, kanal: z.enum(KANAELE), reichweite: zahl, saves: zahl, shares: zahl, klicks: zahl, registrierungen: zahl });

export const markeHochladenEingabe = z.object({
  motiv: text(MAX_MOTIV).min(3, "Bitte kurz beschreiben, was zu sehen ist."),
  art: z.enum(MARKE_ARTEN),
  kanal: z.enum(MARKE_KANAELE),
  lizenz: z.enum(LIZENZEN),
  stil: text(MAX_VIDEO_FELD).optional(),
  thema: text(MAX_VIDEO_FELD).optional(),
  stimme: text(MAX_VIDEO_FELD).optional(),
  skript: text(MAX_SKRIPT).optional(),
});

/** Videodatenbank: nur angegebene Felder ändern sich */
export const videoBeschreibenEingabe = z.object({
  id,
  motiv: text(MAX_MOTIV).min(3, "Bitte kurz beschreiben, was zu sehen ist.").optional(),
  stil: text(MAX_VIDEO_FELD).optional(),
  thema: text(MAX_VIDEO_FELD).optional(),
  stimme: text(MAX_VIDEO_FELD).optional(),
  skript: text(MAX_SKRIPT).optional(),
  status: z.enum(VIDEO_STATUS).optional(),
});

export const vorlageEingabe = z.object({
  name: text(80).min(1, "Die Vorlage braucht einen Namen."),
  format: text(120).optional(),
  hinweis: text(300).optional(),
  link: text(400).min(1, "Bitte einen Link angeben."),
  postFormat: z.enum(FORMATE).optional(),
});
export const vorlageAendernEingabe = vorlageEingabe.partial().extend({ id });
export const hashtagsEingabe = z.object({ hashtags: text(MAX_HASHTAGS) });
