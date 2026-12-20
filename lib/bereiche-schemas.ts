import { z } from "zod";
import { AUSLOESER, FRAGE_TYPEN, MELDUNG_ENTSCHEIDUNGEN, ZIELGRUPPEN, frageEingabeSchema } from "@/lib/prepped-vertrag";
import { SCHUL_QUELLEN, SCHUL_STATUS, SCHULFORMEN_CRM, VERLAUF_ART } from "@/lib/schulen-regeln";
import { THEMA_STATUS, WUNSCH_STATUS, istZeitraum } from "@/lib/roadmap-regeln";

/** Eingabe-Prüfungen für Meldungen, Schulen, Roadmap & Wünsche und Umfragen (Etappe 8). Alles am Server, nie nur im Browser. */

const id = z.string().min(1, "Das fehlt.").max(80);
const uuid = z.string().uuid("Das ist keine gültige Angabe.");
const grund = z.string().trim().min(10, "Bitte gib einen Grund an (mindestens 10 Zeichen).").max(500, "Höchstens 500 Zeichen.");
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Das Datum stimmt nicht.");
const text = (max: number, min = 1, fehler = "Das darf nicht leer sein.") => z.string().trim().min(min, fehler).max(max, `Höchstens ${max} Zeichen.`);
const leerNull = (v: unknown) => (v === "" ? null : v);

// ---------- Meldungen ----------

export const meldungIdEingabe = z.object({ meldungId: id });
export const meldungZustaendigEingabe = z.object({ meldungId: id, zustId: z.preprocess(leerNull, uuid.nullable()) });
export const inhaltAnsehenEingabe = z.object({ meldungId: id, grund });
export const meldungEntscheidenEingabe = z.object({
  meldungId: id,
  entscheidung: z.enum(MELDUNG_ENTSCHEIDUNGEN),
  grund: z.preprocess(leerNull, grund.optional()),
  antwort: z.preprocess(leerNull, text(600).optional()),
  bestaetigt: z.literal(true, { error: "Bitte bestätige die Entscheidung." }),
}).superRefine((e, ctx) => {
  if (e.entscheidung !== "freigeben" && !e.grund) ctx.addIssue({ code: "custom", path: ["grund"], message: "Bitte gib einen Grund an (mindestens 10 Zeichen)." });
});

// ---------- Schulen ----------

export const schuleNeuEingabe = z.object({
  name: text(160, 2, "Der Name der Schule fehlt."),
  ort: text(100, 0).default(""),
  schulform: z.enum(SCHULFORMEN_CRM).default("andere"),
  bundesland: z.string().trim().max(40).default(""),
  ansprechperson: text(100, 0).default(""),
  funktion: text(100, 0).default(""),
  kontaktMail: z.string().trim().max(200).regex(/^([^\s@]+@[^\s@]+\.[^\s@]+)?$/, "Die Mail-Adresse stimmt nicht.").default(""),
  quelle: z.enum(SCHUL_QUELLEN).default("formular"),
});
export const anfrageIdEingabe = z.object({ anfrageId: id });
export const anfrageZuweisenEingabe = z.object({ anfrageId: id, zustId: z.preprocess(leerNull, uuid.nullable()) });
export const anfrageAblehnenEingabe = z.object({ anfrageId: id, grund });
export const schuleIdEingabe = z.object({ schuleId: uuid });
export const schuleStatusEingabe = z.object({ schuleId: uuid, status: z.enum(SCHUL_STATUS) });
export const schuleZustaendigEingabe = z.object({ schuleId: uuid, zustId: z.preprocess(leerNull, uuid.nullable()) });
export const verlaufEingabe = z.object({ schuleId: uuid, art: z.enum(VERLAUF_ART).refine((a) => a === "notiz" || a === "anruf" || a === "mail", "Diese Art gibt es nicht."), text: text(1000) });
export const schrittEingabe = z.object({ schuleId: uuid, schritt: text(160), faellig: tag, zustId: z.preprocess(leerNull, uuid.nullable().optional()) });
export const zugangVerlaengernEingabe = z.object({ preppedSchuleId: id, bestaetigt: z.literal(true, { error: "Bitte bestätige die Verlängerung." }) });

// ---------- Roadmap & Wünsche ----------

export const wunschNeuEingabe = z.object({ text: text(600, 5, "Der Wunsch ist zu kurz."), quelle: z.enum(["mail", "schule", "team"]).default("team") });
export const wunschIdEingabe = z.object({ wunschId: uuid });
export const wunschStatusEingabe = z.object({
  wunschId: uuid,
  status: z.enum(WUNSCH_STATUS),
  begruendung: z.preprocess(leerNull, grund.optional()),
}).superRefine((e, ctx) => {
  if (e.status === "abgelehnt" && !e.begruendung) ctx.addIssue({ code: "custom", path: ["begruendung"], message: "Bitte begründe die Ablehnung (mindestens 10 Zeichen)." });
});
export const wunschThemaEingabe = z.object({ wunschId: uuid, themaId: z.preprocess(leerNull, uuid.nullable()) });
export const themaNeuEingabe = z.object({
  titel: text(120, 3, "Der Titel ist zu kurz."),
  beschreibung: z.string().trim().max(500).default(""),
  zeitraum: z.string().refine(istZeitraum, "Der Zeitraum stimmt nicht."),
  zustId: z.preprocess(leerNull, uuid.nullable().optional()),
});
export const themaStatusEingabe = z.object({ themaId: uuid, status: z.enum(THEMA_STATUS) });
export const themaAufgabeEingabe = z.object({ themaId: uuid, nummer: z.preprocess((v) => (typeof v === "string" ? Number(v.replace(/^PRE-/i, "")) : v), z.number().int().min(1, "Die Aufgabennummer stimmt nicht.")) });
export const themaIdEingabe = z.object({ themaId: uuid });

// ---------- Umfragen ----------

/** Formular „Neue Umfrage“: OHNE die festen Regeln. Die setzt der Server selbst (lib/umfragen/aktionen.ts), nie der Browser. */
export const umfrageFormEingabe = z.object({
  name: text(100, 3, "Der Name ist zu kurz."),
  fragen: z.array(frageEingabeSchema).min(1, "Mindestens eine Frage.").max(3, "Höchstens 3 Fragen."),
  ausloeser: z.enum(AUSLOESER),
  zielgruppe: z.enum(ZIELGRUPPEN),
  anteilProzent: z.number().min(1, "Mindestens 1 Prozent.").max(100, "Höchstens 100 Prozent."),
  laufzeitTage: z.number().int().min(1, "Mindestens 1 Tag.").max(90, "Höchstens 90 Tage."),
  status: z.enum(["entwurf", "aktiv"]),
  bestaetigt: z.literal(true, { error: "Bitte bestätige: nur mit Zustimmung, nie unter 14, anonym." }),
});
export const umfrageStatusEingabe = z.object({ umfrageId: id, status: z.enum(["aktiv", "pausiert", "beendet"]) });
export const umfrageWunschEingabe = z.object({ umfrageId: id, text: text(600, 5, "Der Wunsch ist zu kurz.") });
export { FRAGE_TYPEN };
