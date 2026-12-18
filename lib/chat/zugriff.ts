import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { kanal, kanalMitglied, konto, rolle } from "@/lib/db/schema";
import { melden } from "@/lib/echtzeit";
import { darf, KeinZugriffFehler, pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import type { Meldungen } from "@/lib/chat-regeln";
import type { PersonDaten } from "@/lib/chat-typen";

/**
 * Wer darf in welchen Kanal? Zentrale Stelle für den Chat (wie lib/rechte.ts für die Bereiche):
 * - Lesen und Schreiben setzt das Recht „Chat“ voraus (lesen bzw. voll).
 * - Den INHALT eines Kanals sieht nur, wer Mitglied ist. „Öffentlich“ heißt: sichtbar in „Alle Kanäle“ und selbst
 *   beitretbar (nicht für Externe). Privat und Direktnachrichten sieht kein Nicht-Mitglied, auch nicht per URL.
 * - Wer keinen Zugriff hat, bekommt dieselbe Antwort wie bei einem Kanal, den es nicht gibt (kein Hinweis auf Existenz).
 */

export type KanalInfo = {
  id: string;
  name: string | null;
  art: "kanal" | "dm";
  privat: boolean;
  archiviert: boolean;
  standard: string | null;
  beschreibung: string;
  erstelltVon: string | null;
};

export type KanalZugang = {
  kanal: KanalInfo;
  meldungen: Meldungen;
  darfSchreiben: boolean;
  /** Kanal archivieren, Mitglieder entfernen: Owner, Admin oder wer den Kanal angelegt hat (nur Kanäle, keine DMs) */
  darfVerwalten: boolean;
};

export const istExtern = (z: Zugriff): boolean => z.konto.rolleSchluessel === "extern";
export const istAdminOderOwner = (z: Zugriff): boolean => z.istOwner || z.konto.rolleSchluessel === "admin";

export const KEIN_KANAL = "Diesen Kanal gibt es nicht, oder du hast keinen Zugriff darauf.";

export async function kanalZugang(z: Zugriff, kanalId: string): Promise<KanalZugang> {
  pruefe(z, "chat", "lesen");
  const [zeile] = await db()
    .select({
      id: kanal.id, name: kanal.name, art: kanal.art, privat: kanal.privat, archiviert: kanal.archiviert, standard: kanal.standard,
      beschreibung: kanal.beschreibung, erstelltVon: kanal.erstelltVon, meldungen: kanalMitglied.meldungen,
    })
    .from(kanalMitglied)
    .innerJoin(kanal, eq(kanalMitglied.kanalId, kanal.id))
    .where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
  if (!zeile) throw new KeinZugriffFehler(KEIN_KANAL);
  const art = zeile.art === "dm" ? "dm" : "kanal";
  const meldungen: Meldungen = zeile.meldungen === "alle" || zeile.meldungen === "stumm" ? zeile.meldungen : "erwaehnungen";
  return {
    kanal: { id: zeile.id, name: zeile.name, art, privat: zeile.privat, archiviert: zeile.archiviert, standard: zeile.standard, beschreibung: zeile.beschreibung, erstelltVon: zeile.erstelltVon },
    meldungen,
    darfSchreiben: !zeile.archiviert && darf(z, "chat", "schreiben"),
    darfVerwalten: art === "kanal" && darf(z, "chat", "schreiben") && (istAdminOderOwner(z) || zeile.erstelltVon === z.konto.id),
  };
}

/** Ist schreiben erlaubt? Sonst eine Fehlermeldung, die sagt, woran es liegt */
export function schreibenOderFehler(zug: KanalZugang, z: Zugriff): void {
  if (zug.kanal.archiviert) throw new KeinZugriffFehler("Dieser Kanal ist archiviert. Hier kann nichts mehr geschrieben werden.");
  if (!darf(z, "chat", "schreiben")) throw new KeinZugriffFehler("Du darfst im Chat nur lesen.");
}

/** IDs aller Mitglieder (für Echtzeit-Meldungen und Benachrichtigungen) */
export async function mitgliedIds(kanalId: string): Promise<string[]> {
  const zeilen = await db().select({ id: kanalMitglied.kontoId }).from(kanalMitglied).where(eq(kanalMitglied.kanalId, kanalId));
  return zeilen.map((r) => r.id);
}

/** Meldet allen Mitgliedern per Echtzeit, dass sich im Kanal etwas geändert hat (nur die Kanal-ID, nie Inhalt) */
export async function kanalMelden(kanalId: string, zusaetzlich: string[] = []): Promise<void> {
  const ids = new Set([...(await mitgliedIds(kanalId)), ...zusaetzlich]);
  if (ids.size > 0) await melden({ bereich: "chat", id: kanalId, empfaenger: [...ids] });
}

/** Aktive Konten mit Recht „Chat“ (lesen), für Direktnachrichten und „Mitglied hinzufügen“. Externe sind markiert. */
export async function personenMitChat(ausser?: string, jetzt: Date = new Date()): Promise<(PersonDaten & { extern: boolean })[]> {
  const zeilen = await db()
    .select({ id: konto.id, name: konto.name, farbe: konto.farbe, rolle: rolle.name, schluessel: rolle.schluessel, bis: konto.bis })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.status, "aktiv"))
    .orderBy(konto.name);
  const ergebnis: (PersonDaten & { extern: boolean })[] = [];
  for (const k of zeilen) {
    if (k.id === ausser || (k.bis && k.bis.getTime() < jetzt.getTime())) continue;
    const zg = await zugriffFuerKonto(k.id, jetzt);
    if (!zg || !darf(zg, "chat", "lesen")) continue;
    ergebnis.push({ id: k.id, name: k.name, farbe: k.farbe, rolle: k.rolle ?? "ohne Rolle", extern: k.schluessel === "extern" });
  }
  return ergebnis;
}

/** Mitglieder eines Kanals mit Name, Farbe und Rolle (nur aktive Konten) */
export async function mitgliederVon(kanalId: string): Promise<PersonDaten[]> {
  const zeilen = await db()
    .select({ id: konto.id, name: konto.name, farbe: konto.farbe, rolle: rolle.name })
    .from(kanalMitglied)
    .innerJoin(konto, eq(kanalMitglied.kontoId, konto.id))
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(and(eq(kanalMitglied.kanalId, kanalId), eq(konto.status, "aktiv")))
    .orderBy(konto.name);
  return zeilen.map((r) => ({ id: r.id, name: r.name, farbe: r.farbe, rolle: r.rolle ?? "ohne Rolle" }));
}
