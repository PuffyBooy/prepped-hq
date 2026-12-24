"use server";

import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { KeinZugriffFehler } from "@/lib/rechte";
import { zugriffMitOffenerErklaerung } from "@/lib/sitzung";
import { erklaerungZustimmen } from "@/lib/team/erklaerung";

const eingabe = z.object({ zugestimmt: z.literal(true, { message: "Bitte hake das Kästchen an." }) });

/** Zustimmung zur Mitarbeitererklärung: nur angemeldet, nur für sich selbst, nur mit gesetztem Häkchen (auch am Server geprüft) */
export async function erklaerungZustimmenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const person = await zugriffMitOffenerErklaerung();
    if (!person) throw new KeinZugriffFehler("Bitte melde dich an.");
    const p = eingabe.safeParse(roh);
    if (!p.success) throw new KeinZugriffFehler(p.error.issues[0]?.message ?? "Bitte hake das Kästchen an.");
    await erklaerungZustimmen(person);
  });
}
