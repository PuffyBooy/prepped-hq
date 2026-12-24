import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einrichtungVorlage } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "./fehler";
import { EINGEBAUTE_VORLAGEN, vorlageFuellen } from "./einrichtung-vorlagen";

/** Start-Aufgaben-Vorlagen: eingebaute Standards, überschreibbar und erweiterbar in der Datenbank (ohne Code-Änderung). */

export type VorlageZeile = { schluessel: string; name: string; titel: string; beschreibung: string; eigen: boolean };

export const SCHLUESSEL = /^[a-z][a-z0-9-]{1,29}$/;

export async function vorlagenLesen(): Promise<VorlageZeile[]> {
  const zeilen = await db().select().from(einrichtungVorlage);
  const nachSchluessel = new Map(zeilen.map((r) => [r.schluessel, r]));
  const liste: VorlageZeile[] = EINGEBAUTE_VORLAGEN.map((v) => {
    const r = nachSchluessel.get(v.schluessel);
    return r ? { schluessel: r.schluessel, name: r.name, titel: r.titel, beschreibung: r.beschreibung, eigen: true } : { ...v, eigen: false };
  });
  for (const r of zeilen) {
    if (!EINGEBAUTE_VORLAGEN.some((v) => v.schluessel === r.schluessel)) liste.push({ schluessel: r.schluessel, name: r.name, titel: r.titel, beschreibung: r.beschreibung, eigen: true });
  }
  return liste;
}

export async function vorlageSpeichern(z: Zugriff, e: { schluessel: string; name: string; titel: string; beschreibung: string }): Promise<void> {
  pruefe(z, "team", "schreiben");
  if (!SCHLUESSEL.test(e.schluessel)) throw new Eingabefehler("Der Schlüssel besteht aus 2–30 Kleinbuchstaben, Ziffern und Bindestrichen und beginnt mit einem Buchstaben.");
  const name = e.name.trim();
  const titel = e.titel.trim();
  if (name.length < 2 || name.length > 60) throw new Eingabefehler("Der Name braucht 2 bis 60 Zeichen.");
  if (titel.length < 3 || titel.length > 200) throw new Eingabefehler("Der Titel der Aufgabe braucht 3 bis 200 Zeichen.");
  if (e.beschreibung.length > 5000) throw new Eingabefehler("Der Text darf höchstens 5000 Zeichen haben.");
  await db()
    .insert(einrichtungVorlage)
    .values({ schluessel: e.schluessel, name, titel, beschreibung: e.beschreibung, geaendertVon: z.akteur.id })
    .onConflictDoUpdate({ target: einrichtungVorlage.schluessel, set: { name, titel, beschreibung: e.beschreibung, geaendertVon: z.akteur.id, geaendertAm: new Date() } });
  await protokolliere(z.akteur, "Start-Aufgabe (Vorlage) gespeichert", `${name} (${e.schluessel})`, "einladung");
}

/** Die Aufgabe (Titel und Text) für eine Person aus einer Vorlage */
export async function aufgabeAusVorlage(schluessel: string, name: string, repo: string): Promise<{ titel: string; beschreibung: string; vorlageName: string }> {
  const v = (await vorlagenLesen()).find((x) => x.schluessel === schluessel);
  if (!v) throw new Eingabefehler(`Eine Start-Aufgabe „${schluessel}“ gibt es nicht.`);
  return { titel: vorlageFuellen(v.titel, name, repo), beschreibung: vorlageFuellen(v.beschreibung, name, repo), vorlageName: v.name };
}

export async function vorlageLoeschen(z: Zugriff, schluessel: string): Promise<void> {
  pruefe(z, "team", "schreiben");
  await db().delete(einrichtungVorlage).where(eq(einrichtungVorlage.schluessel, schluessel));
  await protokolliere(z.akteur, "Start-Aufgabe (Vorlage) zurückgesetzt oder entfernt", schluessel, "einladung");
}
