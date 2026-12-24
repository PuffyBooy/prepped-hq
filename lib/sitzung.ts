import "server-only";
import { forbidden, redirect } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { darf, hatZweitenFaktor, KeinZugriffFehler, zfaPflichtAn, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { sichtbareBereiche, type Aktion } from "@/lib/rechte-regeln";
import { MENUE } from "@/lib/menue";

/**
 * Wer ist gerade angemeldet? Wird bei jeder Seite am Server gefragt (nie nur im Browser), und dabei gleich geprüft:
 * Konto gesperrt oder Zugriff abgelaufen = abgemeldet. `cache` hält das Ergebnis nur für diese eine Anfrage.
 * Diese Fassung kennt auch Personen, die der Mitarbeitererklärung noch nicht zugestimmt haben (nur für die Seite zum
 * Zustimmen und zum Umleiten); alles andere benutzt `aktuellerZugriff`.
 */
export const zugriffMitOffenerErklaerung = cache(async (): Promise<Zugriff | null> => {
  // Zuerst headers(): Das markiert die Seite als „dynamisch“ (pro Anfrage). Erst danach darf die Datenbank angefasst
  // werden, sonst versucht `next build` beim Vorab-Rendern eine Verbindung (und scheitert ohne Datenbank).
  const kopf = await headers();
  const sitzung = await auth().api.getSession({ headers: kopf });
  if (!sitzung) return null;
  return zugriffFuerKonto(sitzung.user.id, new Date(), { ohneErklaerung: true });
});

/** Wie `zugriffMitOffenerErklaerung`, aber `null`, solange die Person der Mitarbeitererklärung nicht zugestimmt hat (alle API-Routen, Aktionen, KI) */
export const aktuellerZugriff = cache(async (): Promise<Zugriff | null> => {
  const z = await zugriffMitOffenerErklaerung();
  return z && !z.konto.erklaerungOffen ? z : null;
});

/** Für Seiten, die man nur angemeldet sieht: sonst geht es zur Anmeldung, ohne Zustimmung zur Erklärung zur Zustimmung */
export async function zugriffOderAnmelden(): Promise<Zugriff> {
  const z = await zugriffMitOffenerErklaerung();
  if (!z) redirect("/anmelden");
  if (z.konto.erklaerungOffen) redirect("/erklaerung");
  return z;
}

/**
 * Für jede Seite im HQ: angemeldet sein und das Recht für den Bereich haben (sonst „Kein Zugriff“ mit Status 403).
 * Ist „2FA Pflicht für alle“ an und die Person hat noch keinen zweiten Faktor, geht sie zuerst zur Einrichtung.
 */
export async function seitenZugriff(bereich: string, aktion: Aktion = "lesen"): Promise<Zugriff> {
  const z = await zugriffOderAnmelden();
  if (!darf(z, bereich, aktion)) forbidden();
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) redirect("/konto?pflicht=1");
  return z;
}

/**
 * Für Server-Actions: wer ruft das auf? Ohne Anmeldung, bei gesperrtem Konto und bei offener 2FA-Pflicht wird
 * abgelehnt (die Seiten leiten um, eine Action kann das nicht, sie muss ablehnen). Das Recht für die einzelne
 * Aktion prüfen danach die Funktionen in lib/team/* selbst.
 */
export async function aktionsZugriff(): Promise<Zugriff> {
  const z = await zugriffMitOffenerErklaerung();
  if (!z) throw new KeinZugriffFehler("Bitte melde dich an.");
  if (z.konto.erklaerungOffen) throw new KeinZugriffFehler("Bitte stimme zuerst der Mitarbeitererklärung zu.");
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) throw new KeinZugriffFehler("Richte zuerst 2FA ein (unter „Mein Konto“).");
  return z;
}

/** Id der Sitzung dieses Browsers (um in der Liste „diese Sitzung“ zu markieren) */
export async function aktuelleSitzungId(): Promise<string | null> {
  const kopf = await headers();
  const s = await auth().api.getSession({ headers: kopf });
  return s?.session.id ?? null;
}

/** Erste Seite, die diese Person sehen darf (Ziel nach der Anmeldung, wenn „Heute“ nicht erlaubt ist) */
export function ersteErlaubteSeite(z: Zugriff): string {
  const erlaubt = new Set<string>(sichtbareBereiche(z.lage));
  for (const gruppe of MENUE) {
    for (const punkt of gruppe.punkte) if (erlaubt.has(punkt.bereich)) return punkt.href;
  }
  return "/konto";
}
