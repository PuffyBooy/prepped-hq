"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { verbindungTrennen } from "@/lib/kalender/google-sync";
import { bereichEingabe, aufgabeAusNotizEingabe, idEingabe, notizEingabe, terminAendernEingabe, terminEingabe } from "@/lib/kalender-schemas";
import type { KalenderDaten } from "@/lib/kalender-typen";
import { datenLesen } from "@/lib/kalender/lesen";
import { aufgabeAusNotiz, notizSpeichern, terminAendern, terminAnlegen, terminLoeschen } from "@/lib/kalender/schreiben";
import { schreibenPruefen } from "@/lib/kalender/zugriff";
import { protokolliere } from "@/lib/protokoll";
import { Eingabefehler } from "@/lib/team/fehler";
import { aktionsZugriff } from "@/lib/sitzung";

/**
 * Server-Actions des Kalenders. Jede holt zuerst die angemeldete Person (`aktionsZugriff`) und gibt sie an lib/kalender/*,
 * das Recht prüft und ins Protokoll schreibt. Eingaben werden mit zod geprüft; Fehler kommen als deutscher Text zurück.
 */

type Pruefer<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } };

function lesen<T>(schema: Pruefer<T>, roh: unknown): T {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
}

export async function bereichLadenAktion(roh: unknown): Promise<Ergebnis<{ daten: KalenderDaten }>> {
  return sicher(async () => {
    const b = lesen(bereichEingabe, roh);
    return { daten: await datenLesen(await aktionsZugriff(), b.von, b.bis, new Date(), b.mitSatz === true) };
  });
}

export async function terminAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => terminAnlegen(await aktionsZugriff(), lesen(terminEingabe, roh)));
}

export async function terminAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(terminAendernEingabe, roh);
    await terminAendern(await aktionsZugriff(), p.id, p.termin);
  });
}

export async function terminLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => terminLoeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function notizSpeichernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(notizEingabe, roh);
    await notizSpeichern(await aktionsZugriff(), p.id, p.notiz);
  });
}

export async function aufgabeAusNotizAktion(roh: unknown): Promise<Ergebnis<{ id: string; nummer: number }>> {
  return sicher(async () => {
    const p = lesen(aufgabeAusNotizEingabe, roh);
    return aufgabeAusNotiz(await aktionsZugriff(), p.id, p.text, p.zustaendigId);
  });
}

export async function googleTrennenAktion(): Promise<Ergebnis> {
  return sicher(async () => {
    const z = await aktionsZugriff();
    schreibenPruefen(z);
    if (await verbindungTrennen(z.konto.id)) await protokolliere(z.akteur, "Google Kalender getrennt", z.konto.name, "kalender");
  });
}
