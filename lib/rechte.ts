import { and, count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, konto, passkey, rolle, rolleRecht } from "@/lib/db/schema";
import type { Akteur } from "@/lib/protokoll";
import { erklaerungOffen } from "@/lib/erklaerung";
import { darfRegel, kontoOffen, type Aktion, type Rechtelage, type Stufe } from "@/lib/rechte-regeln";

/**
 * EINZIGE Stelle, an der am Server über Rechte entschieden wird (docs/ARCHITEKTUR.md, „Rechte“).
 * Jede Server-Action, jede API-Route und jede Seite fragt hier. Das Ausblenden im Menü ist nur Komfort.
 * Die reinen Regeln stehen in lib/rechte-regeln.ts (ohne Datenbank, gut testbar).
 */

export type Zugriff = {
  akteur: Akteur;
  konto: {
    id: string;
    name: string;
    email: string;
    farbe: string;
    bis: Date | null;
    rolleId: string | null;
    rolleName: string | null;
    rolleSchluessel: string | null;
    zweiFaktorAn: boolean;
    passkeys: number;
    /** hat noch nicht der aktuellen Mitarbeitererklärung zugestimmt (lib/erklaerung.ts) */
    erklaerungOffen: boolean;
    /** Der Owner hat erlaubt, Social-Posts selbst freizugeben (lib/social/zugriff.ts) */
    socialSelbstFreigeben: boolean;
  };
  lage: Rechtelage;
  istOwner: boolean;
};

/** Wirft die Server-Action oder der Dienst, wenn jemand etwas nicht darf. `geschuetzt` macht daraus eine Antwort. */
export class KeinZugriffFehler extends Error {
  constructor(message = "Dafür hast du keine Berechtigung.") {
    super(message);
    this.name = "KeinZugriffFehler";
  }
}

/** Rechte einer Rolle aus der Datenbank (Bereich → Stufe) */
export async function rechteDerRolle(rolleId: string): Promise<Partial<Record<string, Stufe>>> {
  const zeilen = await db().select({ bereich: rolleRecht.bereich, stufe: rolleRecht.stufe }).from(rolleRecht).where(eq(rolleRecht.rolleId, rolleId));
  const rechte: Partial<Record<string, Stufe>> = {};
  for (const z of zeilen) if (z.stufe === "voll" || z.stufe === "lesen" || z.stufe === "keins") rechte[z.bereich] = z.stufe;
  return rechte;
}

/**
 * Wer ist dieses Konto, und was darf es? `null`, wenn es das Konto nicht gibt, es gesperrt ist oder sein
 * Ablaufdatum vorbei ist (so wirkt ein abgelaufener Zugang sofort, auch bevor der Worker ihn sperrt).
 */
export async function zugriffFuerKonto(kontoId: string, jetzt: Date = new Date(), optionen: { ohneErklaerung?: boolean } = {}): Promise<Zugriff | null> {
  const [k] = await db()
    .select({
      id: konto.id, name: konto.name, email: konto.email, farbe: konto.farbe, status: konto.status, bis: konto.bis, gesperrtBis: konto.gesperrtBis,
      zfa: konto.twoFactorEnabled, bereiche: konto.bereiche, rolleId: konto.rolleId,
      rolleName: rolle.name, rolleSchluessel: rolle.schluessel, erklaerungFassung: konto.erklaerungFassung, socialSelbstFreigeben: konto.socialSelbstFreigeben,
    })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.id, kontoId));
  if (!k || !kontoOffen(k.status, k.gesperrtBis, jetzt)) return null;
  if (k.bis && k.bis.getTime() < jetzt.getTime()) return null;
  // Ohne Zustimmung zur Mitarbeitererklärung bleibt alles zu: Seiten, Aktionen, KI-Connector, Erinnerungen.
  // `ohneErklaerung` nur für die Seite zum Zustimmen (lib/sitzung.ts) und für Empfänger-Listen (Erinnerungen, Alarme, Einladungen), damit nichts verloren geht.
  const offen = erklaerungOffen(k.erklaerungFassung);
  if (offen && !optionen.ohneErklaerung) return null;
  const rechte = k.rolleId ? await rechteDerRolle(k.rolleId) : {};
  const [pk] = await db().select({ n: count() }).from(passkey).where(eq(passkey.userId, k.id));
  return {
    akteur: { id: k.id, name: k.name },
    konto: {
      id: k.id, name: k.name, email: k.email, farbe: k.farbe, bis: k.bis, rolleId: k.rolleId,
      rolleName: k.rolleName, rolleSchluessel: k.rolleSchluessel, zweiFaktorAn: k.zfa, passkeys: pk?.n ?? 0, erklaerungOffen: offen, socialSelbstFreigeben: k.socialSelbstFreigeben,
    },
    lage: { rolleSchluessel: k.rolleSchluessel, rechte, bereiche: k.bereiche },
    istOwner: k.rolleSchluessel === "owner",
  };
}

/** Rechtelage einer Rolle ohne Einschränkung (für die Vorschau „So sieht das Menü für diese Rolle aus“) */
export async function lageFuerRolle(rolleId: string): Promise<Rechtelage | null> {
  const [r] = await db().select({ schluessel: rolle.schluessel }).from(rolle).where(eq(rolle.id, rolleId));
  if (!r) return null;
  return { rolleSchluessel: r.schluessel, rechte: await rechteDerRolle(rolleId), bereiche: null };
}

export function darf(z: Zugriff, bereich: string, aktion: Aktion): boolean {
  return darfRegel(z.lage, bereich, aktion);
}

/** Wirft `KeinZugriffFehler`, wenn die Aktion nicht erlaubt ist */
export function pruefe(z: Zugriff, bereich: string, aktion: Aktion): void {
  if (!darf(z, bereich, aktion)) throw new KeinZugriffFehler();
}

/** Sonderrechte nur für den Owner, nicht übertragbar (Rollen ändern, 2FA-Pflicht, Rechte-Matrix) */
export function nurOwner(z: Zugriff): void {
  if (!z.istOwner) throw new KeinZugriffFehler("Das darf nur der Owner.");
}

/** Gilt „2FA Pflicht für alle“? (Team & Zugänge → Allgemein, nur der Owner schaltet es ein) */
export async function zfaPflichtAn(): Promise<boolean> {
  const [e] = await db().select({ wert: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, "zfa_pflicht"));
  return e?.wert === true;
}

/** Hat die Person einen zweiten Faktor? Ein Passkey zählt (Gerät + Fingerabdruck/PIN sind schon zwei Faktoren). */
export const hatZweitenFaktor = (z: Zugriff) => z.konto.zweiFaktorAn || z.konto.passkeys > 0;

/** Rolle nach Name oder Schlüssel (für Seeds und Skripte) */
export async function rolleIdVon(schluessel: string): Promise<string | null> {
  const [r] = await db().select({ id: rolle.id }).from(rolle).where(and(eq(rolle.schluessel, schluessel)));
  return r?.id ?? null;
}
