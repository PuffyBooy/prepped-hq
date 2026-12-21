"use server";

import { sicher, sicherInstallation, type Ergebnis } from "@/lib/aktion";
import { budgetEingabe, sentryAufgabeEingabe, tageslimitEingabe, zeitraumEingabe } from "@/lib/nutzer-schemas";
import { aktionsZugriff } from "@/lib/sitzung";
import { Eingabefehler } from "@/lib/team/fehler";
import { zahlenDaten, zeitraumVon, type ZahlenDaten } from "@/lib/zahlen/lesen";
import { aufgabeAusSentry, budgetSetzen, tageslimitSetzen } from "@/lib/zahlen/schreiben";
import { sentryTop5 } from "@/lib/integrationen/sentry";
import { speicherLesen } from "@/lib/zahlen/speicher";
import { sentryProblemSchema } from "@/lib/zahlen/lesen";

/** Server-Actions von Zahlen. Jede holt die angemeldete Person und gibt sie an lib/zahlen/*, das das Recht prüft und protokolliert. */

type Pruefer<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } };
function lesen<T>(schema: Pruefer<T>, roh: unknown): T {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
}

export async function zahlenLadenAktion(roh: unknown): Promise<Ergebnis<{ daten: ZahlenDaten }>> {
  return sicherInstallation(async () => {
    const e = lesen(zeitraumEingabe, roh);
    return { daten: await zahlenDaten(await aktionsZugriff(), zeitraumVon(e.tage), e.erzwingen === true) };
  });
}

export async function budgetAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => budgetSetzen(await aktionsZugriff(), lesen(budgetEingabe, roh)));
}

export async function tageslimitAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const e = lesen(tageslimitEingabe, roh);
    await tageslimitSetzen(await aktionsZugriff(), e.funktion, e.limit);
  });
}

/** Die Daten des Fehlers kommen aus dem Zwischenspeicher bzw. von Sentry, nie aus dem Browser (sonst könnte man beliebige Texte als „Sentry“ ausgeben) */
export async function sentryAufgabeAktion(roh: unknown): Promise<Ergebnis<{ nummer: number; id: string }>> {
  return sicher(async () => {
    const e = lesen(sentryAufgabeEingabe, roh);
    const z = await aktionsZugriff();
    let liste = (await speicherLesen("sentry", sentryProblemSchema))?.daten ?? [];
    let p = liste.find((x) => x.id === e.id);
    if (!p) {
      const live = await sentryTop5();
      if (live.zustand === "ok") { liste = live.daten; p = liste.find((x) => x.id === e.id); }
    }
    if (!p) throw new Eingabefehler("Diesen Fehler gibt es in der Liste nicht mehr. Bitte aktualisiere die Seite.");
    return aufgabeAusSentry(z, p);
  });
}
