import "server-only";
import { forbidden, redirect } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { darf, zfaPflichtAn, hatZweitenFaktor, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { sichtbareBereiche, type Aktion } from "@/lib/rechte-regeln";
import { MENUE } from "@/lib/menue";

/**
 * Wer ist gerade angemeldet? Wird bei jeder Seite am Server gefragt (nie nur im Browser), und dabei gleich geprüft:
 * Konto gesperrt oder Zugriff abgelaufen = abgemeldet. `cache` hält das Ergebnis nur für diese eine Anfrage.
 */
export const aktuellerZugriff = cache(async (): Promise<Zugriff | null> => {
  const sitzung = await auth().api.getSession({ headers: await headers() });
  if (!sitzung) return null;
  return zugriffFuerKonto(sitzung.user.id);
});

/** Für Seiten, die man nur angemeldet sieht: sonst geht es zur Anmeldung */
export async function zugriffOderAnmelden(): Promise<Zugriff> {
  const z = await aktuellerZugriff();
  if (!z) redirect("/anmelden");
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

/** Erste Seite, die diese Person sehen darf (Ziel nach der Anmeldung, wenn „Heute“ nicht erlaubt ist) */
export function ersteErlaubteSeite(z: Zugriff): string {
  const erlaubt = new Set<string>(sichtbareBereiche(z.lage));
  for (const gruppe of MENUE) {
    for (const punkt of gruppe.punkte) if (erlaubt.has(punkt.bereich)) return punkt.href;
  }
  return "/konto";
}
