import "server-only";
import { kontoLesen, preppedAktion, preppedEingerichtet, type Handelnder } from "@/lib/integrationen/prepped";
import { kontoAktionEingabe } from "@/lib/nutzer-schemas";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { KONTO_AKTION_NAME, kontoAktionErlaubt } from "@/lib/zahlen-regeln";

/**
 * Support-Aktionen auf einem Prepped-Konto (Aktions-Schnittstelle, docs/PREPPED-SCHNITTSTELLE.md). Reihenfolge, immer gleich:
 * 1. Eingabe prüfen (zod), inklusive „bestätigt“ (der Knopf fragt vorher nach)
 * 2. Recht am Server: „Nutzer“ voll; sperren, entsperren und Tutor-Limit nur der Owner (Support: nur Passwort-Link)
 * 3. Konto bei Prepped nachschlagen (so steht im Protokoll die echte Nummer, nie ein Wert aus dem Browser)
 * 4. Aktion bei Prepped auslösen; das Ergebnis steht im HQ-Protokoll, ob es geklappt hat oder nicht
 * Ist Prepped nicht verbunden, geschieht nichts (ruhiger Hinweis).
 */

export async function kontoAktion(z: Zugriff, roh: unknown): Promise<{ hinweis: string }> {
  const p = kontoAktionEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const e = p.data;
  pruefe(z, "nutzer", "schreiben");
  if (!kontoAktionErlaubt(e.aktion, z.istOwner, true)) throw new KeinZugriffFehler("Diese Aktion darf nur der Owner.");
  if (!preppedEingerichtet()) throw new Eingabefehler("Prepped ist nicht verbunden. Die Aktion wurde nicht ausgeführt.");

  const wer: Handelnder = { id: z.konto.id, rolle: z.konto.rolleName };
  const konto = await kontoLesen(e.kontoId, wer);
  if (konto.zustand !== "ok") throw new Eingabefehler(`Das Konto konnte nicht geladen werden: ${konto.zustand === "fehler" ? konto.grund : "Prepped ist nicht verbunden."}`);
  const k = konto.daten;
  if (k.status === "geloescht") throw new Eingabefehler("Dieses Konto ist gelöscht.");
  if (e.aktion === "sperren" && k.status === "gesperrt") throw new Eingabefehler("Dieses Konto ist schon gesperrt.");
  if (e.aktion === "entsperren" && k.status !== "gesperrt") throw new Eingabefehler("Dieses Konto ist nicht gesperrt.");

  const ziel = `Konto ${k.nummer}`;
  const r = await preppedAktion(e.aktion, { kontoId: e.kontoId, grund: e.grund, tutorLimitTag: e.tutorLimitTag }, wer);
  if (r.zustand !== "ok") {
    await protokolliere(z.akteur, `${KONTO_AKTION_NAME[e.aktion]} fehlgeschlagen`, ziel, "prepped");
    throw new Eingabefehler(r.zustand === "fehler" ? `Prepped hat die Aktion nicht ausgeführt: ${r.grund}` : "Prepped ist nicht verbunden.");
  }
  await protokolliere(z.akteur, KONTO_AKTION_NAME[e.aktion], e.aktion === "tutor-limit" ? `${ziel}: ${e.tutorLimitTag} pro Tag` : e.grund ? `${ziel}: ${e.grund}` : ziel, "prepped");
  return { hinweis: e.aktion === "passwort-link" ? "Der Passwort-Link ist unterwegs." : `${KONTO_AKTION_NAME[e.aktion]}: erledigt.` };
}
