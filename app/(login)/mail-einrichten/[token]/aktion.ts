"use server";

import { sicher, type Ergebnis } from "@/lib/aktion";
import { einrichtungEingabe } from "@/lib/postfach-schemas";
import { passwortMitLinkSetzen } from "@/lib/postfach/adressen";
import { Eingabefehler } from "@/lib/team/fehler";

/** Öffentliche Aktion (ohne Anmeldung): Die Person setzt ihr Mail-Passwort über den Einmal-Link. Das Passwort wird nicht gespeichert. */
export async function passwortSetzenAktion(roh: unknown): Promise<Ergebnis<{ adresse: string }>> {
  return sicher(async () => {
    const p = einrichtungEingabe.safeParse(roh);
    if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
    return passwortMitLinkSetzen(p.data.token, p.data.passwort);
  });
}
