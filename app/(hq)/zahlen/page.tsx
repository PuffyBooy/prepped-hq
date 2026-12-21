import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { seitenZugriff } from "@/lib/sitzung";
import { zahlenDaten, zeitraumVon } from "@/lib/zahlen/lesen";
import { ZahlenSeite } from "./zahlen-seite";

export const metadata = { title: "Zahlen" };
export const dynamic = "force-dynamic";

const TABS = ["ueberblick", "wachstum", "ki", "technik", "finanzen"] as const;

/** Zahlen (docs/SEITEN.md, Entwurf Zahlen.dc.html): nur Summen, nie Personen. Fehlt eine Quelle, zeigt der Tab einen ruhigen Hinweis. */
export default async function Zahlen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("zahlen");
    const sp = await searchParams;
    const tage = zeitraumVon(Array.isArray(sp.tage) ? sp.tage[0] : sp.tage);
    const tab = (TABS as readonly string[]).includes(String(sp.tab)) ? String(sp.tab) : "ueberblick";
    const daten = await zahlenDaten(z, tage);
    return (
      <Seitenrahmen seite="Zahlen">
        <InstallationsWahl />
        <ZahlenSeite key={`${tage}`} start={daten} anfangTab={tab} />
      </Seitenrahmen>
    );
  });
}
