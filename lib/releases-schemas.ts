import { z } from "zod";
import { KANAELE } from "@/lib/social-regeln";
import { MAX_RELEASE_TEXT, REL_BEREICHE } from "@/lib/releases-regeln";

/** Eingabe-Prüfungen für Releases (alles am Server, nie nur im Browser) */

const id = z.string().uuid("Das ist keine gültige Angabe.");

export const releaseIdEingabe = z.object({ id });

export const releaseAendernEingabe = z.object({
  id,
  text: z.string().trim().min(1, "Der Changelog-Text darf nicht leer sein.").max(MAX_RELEASE_TEXT, `Höchstens ${MAX_RELEASE_TEXT} Zeichen.`),
  bereich: z.enum(REL_BEREICHE),
  oeffentlich: z.boolean(),
});

/** Posten nach außen (auch in den Chat) gibt es nur mit ausdrücklicher Bestätigung: `bestaetigt` muss genau `true` sein */
export const releasePostenEingabe = z.object({ id, bestaetigt: z.literal(true, { error: "Bitte bestätige das Posten." }) });

export const releaseSocialEingabe = z.object({ id, kanaele: z.array(z.enum(KANAELE)).min(1, "Wähle mindestens einen Kanal.").max(KANAELE.length) });
