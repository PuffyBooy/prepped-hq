import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { antwortVorlage } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import type { Zugriff } from "@/lib/rechte";
import { schreibenPruefen } from "./zugriff";

/** Antwort-Vorlagen (Textbausteine). Anlegen und Ändern darf, wer im Postfach schreiben darf; Einfügen ist reiner Text im Formular. */

export async function vorlageAnlegen(z: Zugriff, e: { titel: string; text: string }): Promise<{ id: string }> {
  schreibenPruefen(z);
  const [da] = await db().select({ id: antwortVorlage.id }).from(antwortVorlage).where(eq(antwortVorlage.titel, e.titel));
  if (da) throw new Eingabefehler("Eine Vorlage mit diesem Titel gibt es schon.");
  const [neu] = await db().insert(antwortVorlage).values(e).returning({ id: antwortVorlage.id });
  return { id: neu!.id };
}

export async function vorlageAendern(z: Zugriff, id: string, e: { titel: string; text: string }): Promise<void> {
  schreibenPruefen(z);
  const [x] = await db().update(antwortVorlage).set(e).where(eq(antwortVorlage.id, id)).returning({ id: antwortVorlage.id });
  if (!x) throw new Eingabefehler("Diese Vorlage gibt es nicht mehr.");
}

export async function vorlageLoeschen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  await db().delete(antwortVorlage).where(eq(antwortVorlage.id, id));
}
