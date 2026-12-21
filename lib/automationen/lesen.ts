import "server-only";
import { sentryEingerichtet } from "@/lib/integrationen/sentry";
import type { Zugriff } from "@/lib/rechte";
import { AUTOMATION_INFO, AUTOMATIONEN, darfAutomation, type Automation } from "./regeln";
import { zeitEinstellungLesen } from "./schreiben";

export type AutomationZeile = { schluessel: Automation; name: string; info: string; an: boolean; moeglich: boolean; hinweis: string | null };

/** Daten für die Karte „Zeitgesteuert“ im Tab „Automatik“: nur die eigenen Schalter, keine fremden Einstellungen */
export async function zeitSeite(z: Zugriff): Promise<{ automationen: AutomationZeile[] }> {
  const e = await zeitEinstellungLesen(z.konto.id);
  const automationen = AUTOMATIONEN.map((a) => {
    const moeglich = darfAutomation(z.konto.rolleSchluessel, a);
    return {
      schluessel: a, name: AUTOMATION_INFO[a].name, info: AUTOMATION_INFO[a].info, an: moeglich && e[a], moeglich,
      hinweis: !moeglich ? "Das stellen nur Owner und Admin ein." : a === "sentry_aufgabe" && !sentryEingerichtet() ? "Sentry ist noch nicht verbunden, bis dahin tut diese Automation nichts." : null,
    };
  });
  return { automationen };
}
