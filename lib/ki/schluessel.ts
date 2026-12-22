import "server-only";
import { and, count, eq, sql } from "drizzle-orm";
import { z as zod } from "zod";
import { db } from "@/lib/db";
import { kiToken, kiVerbindung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { hatZweitenFaktor, zfaPflichtAn, KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { verbindenVerboten } from "./oauth";
import { neuesToken } from "./token";

/**
 * Zugangsschlüssel: Für KI-Programme, bei denen die Anmeldung im Browser nicht klappt (z. B. Codex, wenn es das neue Token nicht
 * benutzt). Der Schlüssel ist ein langes Zugriffs-Token einer eigenen Verbindung: Er gilt mit genau den Rechten der Person, steht nur
 * als Hash in der Datenbank, wird einmal angezeigt und ist über „Trennen“ sofort widerrufen (dieselbe Prüfung wie bei OAuth in
 * `sitzungPruefen`, also auch dieselben Sperren: Pause, entzogener KI-Zugang, gesperrtes Konto).
 */
export const SCHLUESSEL_CLIENT = "zugangsschluessel";
export const SCHLUESSEL_TAGE = 180;
export const MAX_SCHLUESSEL = 5;

const eingabe = zod.object({ name: zod.string().trim().min(1, "Bitte gib dem Schlüssel einen Namen.").max(40, "Der Name ist zu lang (höchstens 40 Zeichen).") });

export async function schluesselErzeugen(z: Zugriff, roh: unknown, jetzt: Date = new Date()): Promise<{ schluessel: string; bis: string }> {
  const p = eingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  // Wie bei der Anmeldung im Browser: Ist 2FA Pflicht, braucht die Person zuerst einen zweiten Faktor
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) throw new KeinZugriffFehler("Richte zuerst 2FA oder einen Passkey ein, dann kannst du einen Schlüssel erstellen.");
  const verboten = await verbindenVerboten(z, "andere");
  if (verboten) throw new KeinZugriffFehler(verboten);
  const [offen] = await db().select({ n: count() }).from(kiVerbindung).where(and(eq(kiVerbindung.kontoId, z.konto.id), eq(kiVerbindung.clientId, SCHLUESSEL_CLIENT), sql`${kiVerbindung.getrenntAm} is null`));
  if ((offen?.n ?? 0) >= MAX_SCHLUESSEL) throw new Eingabefehler(`Du hast schon ${MAX_SCHLUESSEL} Schlüssel. Trenne zuerst einen, den du nicht mehr brauchst.`);
  const name = `Schlüssel: ${p.data.name}`;
  const t = neuesToken("zugriff");
  const bis = new Date(jetzt.getTime() + SCHLUESSEL_TAGE * 86_400_000);
  const [v] = await db().insert(kiVerbindung).values({ kontoId: z.konto.id, clientId: SCHLUESSEL_CLIENT, ki: "andere", name }).returning({ id: kiVerbindung.id });
  if (!v) throw new Error("Verbindung wurde nicht angelegt.");
  await db().insert(kiToken).values({ verbindungId: v.id, art: "zugriff", tokenHash: t.hash, bis });
  await protokolliere(z.akteur, "KI-Zugangsschlüssel erstellt", name, "ki");
  return { schluessel: t.token, bis: bis.toISOString() };
}
