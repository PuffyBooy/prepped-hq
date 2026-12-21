"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { eingerichteteInstallationen, INSTALLATION_COOKIE } from "@/lib/integrationen/installationen";
import { aktionsZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";

const eingabe = z.object({ kennung: z.string().min(1).max(40) });

/**
 * Installation wählen (Cookie `hq_installation`). Angemeldet sein genügt: Das Cookie wählt nur aus, welche Installation die Seiten zeigen.
 * Die Kennung muss zu einer EINGERICHTETEN Installation gehören; alles andere wird abgelehnt. Rechte prüfen Seiten und Funktionen weiter selbst.
 */
export async function installationWaehlenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await aktionsZugriff();
    const p = eingabe.safeParse(roh);
    if (!p.success || !eingerichteteInstallationen().some((i) => i.kennung === p.data.kennung)) throw new Eingabefehler("Diese Installation gibt es nicht.");
    (await cookies()).set(INSTALLATION_COOKIE, p.data.kennung, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 24 * 3600 });
  });
}
