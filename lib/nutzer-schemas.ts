import { z } from "zod";
import { ALTERSGRUPPEN, KONTO_ROLLEN, KONTO_STATUS, SCHULFORMEN, SORTIERUNGEN } from "@/lib/prepped-vertrag";
import { KONTO_AKTIONEN, NOTFALL_GRUND_MIN, NOTFALL_MAX_MIN, NOTFALL_STANDARD_MIN } from "@/lib/zahlen-regeln";

/** Eingabe-Prüfungen für Prepped-Nutzer (alles am Server, nie nur im Browser) */

const leerZuUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);
const wahl = <T extends readonly [string, ...string[]]>(werte: T) => z.preprocess(leerZuUndefined, z.enum(werte).optional()).catch(undefined);

/** Suchleiste und Filter der Konten-Liste (aus der Adresse, darum großzügig: Unbekanntes wird verworfen, nie ein Fehler) */
export const kontenFilterEingabe = z.object({
  suche: z.preprocess(leerZuUndefined, z.string().trim().max(80).optional()).catch(undefined),
  rolle: wahl(KONTO_ROLLEN),
  alter: wahl(ALTERSGRUPPEN),
  status: wahl(KONTO_STATUS),
  schulform: wahl(SCHULFORMEN),
  sortierung: wahl(SORTIERUNGEN),
  seite: z.preprocess((v) => Number(v), z.number().int().min(1).max(10_000)).catch(1),
});
export type KontenFilterEingabe = z.infer<typeof kontenFilterEingabe>;

const kontoId = z.string().min(1, "Das Konto fehlt.").max(80);
const bestaetigt = z.literal(true, { error: "Bitte bestätige die Aktion." });
const grund = z.string().trim().min(NOTFALL_GRUND_MIN, `Bitte gib einen Grund an (mindestens ${NOTFALL_GRUND_MIN} Zeichen).`).max(500, "Höchstens 500 Zeichen.");

export const kontoAktionEingabe = z.object({
  aktion: z.enum(KONTO_AKTIONEN),
  kontoId,
  bestaetigt,
  grund: grund.optional(),
  tutorLimitTag: z.number().int().min(0, "Das Limit kann nicht negativ sein.").max(500, "Höchstens 500 pro Tag.").optional(),
}).superRefine((e, ctx) => {
  if ((e.aktion === "sperren" || e.aktion === "entsperren") && !e.grund) ctx.addIssue({ code: "custom", path: ["grund"], message: `Bitte gib einen Grund an (mindestens ${NOTFALL_GRUND_MIN} Zeichen).` });
  if (e.aktion === "tutor-limit" && e.tutorLimitTag === undefined) ctx.addIssue({ code: "custom", path: ["tutorLimitTag"], message: "Bitte gib das neue Limit an." });
});

export const einsichtStartenEingabe = z.object({
  kontoId,
  grund,
  dauerMin: z.number().int().min(5, "Mindestens 5 Minuten.").max(NOTFALL_MAX_MIN, `Höchstens ${NOTFALL_MAX_MIN} Minuten.`).default(NOTFALL_STANDARD_MIN),
  bestaetigt,
});

export const einsichtBeendenEingabe = z.object({ id: z.string().uuid("Das ist keine gültige Angabe.") });
export const kontoIdEingabe = z.object({ kontoId });

export const budgetEingabe = z.object({ wochenbudget: z.number().finite(), warnschwelle: z.number().finite() });
export const tageslimitEingabe = z.object({ funktion: z.string().trim().min(1).max(60).regex(/^[\w.-]+$/, "Ungültiger Name."), limit: z.number().finite().nullable() });
export const sentryAufgabeEingabe = z.object({ id: z.string().min(1).max(60) });
export const zeitraumEingabe = z.object({ tage: z.number().int().optional(), erzwingen: z.boolean().optional() });
