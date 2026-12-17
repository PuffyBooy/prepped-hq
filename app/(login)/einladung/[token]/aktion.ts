"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { kontoAusEinladungAnlegen } from "@/lib/team/konto-anlegen";

/**
 * Konto aus einer Einladung anlegen und gleich anmelden. Öffentlich erreichbar (die Person hat noch kein Konto);
 * geschützt durch den geheimen Token im Link (7 Tage, einmalig). Eingaben prüft Zod in kontoAusEinladungAnlegen.
 */
export async function kontoAnlegen(roh: { token: string; name: string; passwort: string; datenschutzGelesen: boolean }): Promise<Ergebnis> {
  return sicher(async () => {
    const neu = await kontoAusEinladungAnlegen(roh);
    // gleich anmelden (setzt das Cookie über das Plugin nextCookies)
    await auth().api.signInEmail({ body: { email: neu.mail, password: roh.passwort }, headers: await headers() });
  });
}
