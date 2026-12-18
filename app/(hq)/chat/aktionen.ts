"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import {
  anEingabe, archivEingabe, bearbeitenEingabe, dmEingabe, geloestEingabe, idEingabe, kanalAnlegenEingabe, kanalEingabe, meldungenEingabe,
  mitgliedEingabe, reaktionEingabe, sendenEingabe, sucheEingabe, verlaufEingabe,
} from "@/lib/chat-schemas";
import type { ChatSuchTreffer, KanalDetails, KanalImBrowser, KanalZeile, NachrichtDaten, ThreadDaten, VerlaufDaten } from "@/lib/chat-typen";
import {
  alleKanaele, archivSetzen, beitreten, direktnachrichtOeffnen, kanalAnlegen, meldungenSetzen, meineKanaele, mitgliedEntfernen, mitgliedHinzufuegen,
  personenFuerDirektnachricht, verlassen,
} from "@/lib/chat/kanaele";
import { nachrichtenSuchen } from "@/lib/chat/suche";
import { anheften, bearbeiten, loeschen, loesen, reagieren, senden, speichern } from "@/lib/chat/schreiben";
import { alsGelesenMarkieren, detailsLesen, gespeicherteLesen, threadLesen, verlaufLesen } from "@/lib/chat/verlauf";
import { Eingabefehler } from "@/lib/team/fehler";
import { aktionsZugriff } from "@/lib/sitzung";

/**
 * Server-Actions des Chats. Jede holt zuerst die angemeldete Person (`aktionsZugriff`) und gibt sie an lib/chat/*,
 * das Mitgliedschaft und Rechte selbst prüft. Eingaben werden mit zod geprüft; Fehler kommen als deutscher Text zurück.
 */

type Pruefer<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } };

function lesen<T>(schema: Pruefer<T>, roh: unknown): T {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
}

export async function kanaeleLadenAktion(): Promise<Ergebnis<{ kanaele: KanalZeile[] }>> {
  return sicher(async () => ({ kanaele: await meineKanaele(await aktionsZugriff()) }));
}

export async function alleKanaeleAktion(): Promise<Ergebnis<{ kanaele: KanalImBrowser[] }>> {
  return sicher(async () => ({ kanaele: await alleKanaele(await aktionsZugriff()) }));
}

export async function verlaufLadenAktion(roh: unknown): Promise<Ergebnis<VerlaufDaten>> {
  return sicher(async () => {
    const p = lesen(verlaufEingabe, roh);
    return verlaufLesen(await aktionsZugriff(), p.kanalId, p.vor ? new Date(p.vor) : null);
  });
}

export async function threadLadenAktion(roh: unknown): Promise<Ergebnis<ThreadDaten>> {
  return sicher(async () => threadLesen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function detailsLadenAktion(roh: unknown): Promise<Ergebnis<{ details: KanalDetails }>> {
  return sicher(async () => ({ details: await detailsLesen(await aktionsZugriff(), lesen(kanalEingabe, roh).kanalId) }));
}

export async function gelesenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => alsGelesenMarkieren(await aktionsZugriff(), lesen(kanalEingabe, roh).kanalId));
}

export async function gespeichertLadenAktion(): Promise<Ergebnis<{ nachrichten: (NachrichtDaten & { kanalName: string })[] }>> {
  return sicher(async () => ({ nachrichten: await gespeicherteLesen(await aktionsZugriff()) }));
}

export async function chatSucheAktion(roh: unknown): Promise<Ergebnis<{ treffer: ChatSuchTreffer[] }>> {
  return sicher(async () => ({ treffer: await nachrichtenSuchen(await aktionsZugriff(), lesen(sucheEingabe, roh).q) }));
}

export async function sendenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => senden(await aktionsZugriff(), lesen(sendenEingabe, roh)));
}

export async function bearbeitenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(bearbeitenEingabe, roh);
    await bearbeiten(await aktionsZugriff(), p.id, p.text);
  });
}

export async function loeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => loeschen(await aktionsZugriff(), lesen(idEingabe, roh).id));
}

export async function reagierenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(reaktionEingabe, roh);
    await reagieren(await aktionsZugriff(), p.id, p.zeichen);
  });
}

export async function anheftenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(anEingabe, roh);
    await anheften(await aktionsZugriff(), p.id, p.an);
  });
}

export async function loesenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(geloestEingabe, roh);
    await loesen(await aktionsZugriff(), p.id, p.geloest);
  });
}

export async function speichernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(anEingabe, roh);
    await speichern(await aktionsZugriff(), p.id, p.an);
  });
}

export async function kanalAnlegenAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => kanalAnlegen(await aktionsZugriff(), lesen(kanalAnlegenEingabe, roh)));
}

export async function beitretenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => beitreten(await aktionsZugriff(), lesen(kanalEingabe, roh).kanalId));
}

export async function verlassenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => verlassen(await aktionsZugriff(), lesen(kanalEingabe, roh).kanalId));
}

export async function mitgliedHinzufuegenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(mitgliedEingabe, roh);
    await mitgliedHinzufuegen(await aktionsZugriff(), p.kanalId, p.kontoId);
  });
}

export async function mitgliedEntfernenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(mitgliedEingabe, roh);
    await mitgliedEntfernen(await aktionsZugriff(), p.kanalId, p.kontoId);
  });
}

export async function meldungenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(meldungenEingabe, roh);
    await meldungenSetzen(await aktionsZugriff(), p.kanalId, p.meldungen as "alle" | "erwaehnungen" | "stumm");
  });
}

export async function archivAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = lesen(archivEingabe, roh);
    await archivSetzen(await aktionsZugriff(), p.kanalId, p.archiviert);
  });
}

export async function personenLadenAktion(): Promise<Ergebnis<{ personen: { id: string; name: string; rolle: string }[] }>> {
  return sicher(async () => ({ personen: await personenFuerDirektnachricht(await aktionsZugriff()) }));
}

export async function direktnachrichtAktion(roh: unknown): Promise<Ergebnis<{ id: string }>> {
  return sicher(async () => direktnachrichtOeffnen(await aktionsZugriff(), lesen(dmEingabe, roh).kontoIds));
}

