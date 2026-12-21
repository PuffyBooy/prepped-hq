import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { schulenSeite } from "@/lib/schulen/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { SchulenSeite } from "./schulen-seite";

export const metadata = { title: "Schulen" };
export const dynamic = "force-dynamic";

/**
 * Schulen (Schul-CRM, docs/SEITEN.md, Entwurf Schulen.dc.html). Anfragen und Schul-Zugänge kommen aus Prepped (nur gelesen, Zugänge nur als
 * Summen), das CRM selbst gehört dem HQ. Aus einer Erinnerung kommt man mit ?schule=… direkt zum Panel.
 */
export default async function Schulen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("schulen");
    const sp = await searchParams;
    const daten = await schulenSeite(z);
    const wunsch = Array.isArray(sp.schule) ? sp.schule[0] : sp.schule;
    return (
      <Seitenrahmen seite="Schulen">
        <InstallationsWahl />
        <SchulenSeite daten={daten} anfangSchule={wunsch && daten.schulen.some((s) => s.id === wunsch) ? wunsch : null} />
      </Seitenrahmen>
    );
  });
}
