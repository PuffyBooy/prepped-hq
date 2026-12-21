import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { roadmapSeite } from "@/lib/roadmap/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { RoadmapSeite } from "./roadmap-seite";

export const metadata = { title: "Roadmap & Wünsche" };
export const dynamic = "force-dynamic";

/** Roadmap & Wünsche (docs/SEITEN.md, Entwurf Roadmap.dc.html). Wünsche kommen anonym: nur Text, Rolle, Stimmen. */
export default async function Roadmap({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("roadmap");
    const sp = await searchParams;
    const daten = await roadmapSeite(z);
    return (
      <Seitenrahmen seite="Roadmap & Wünsche">
        <InstallationsWahl />
        <RoadmapSeite daten={daten} anfangTab={sp.tab === "wuensche" ? "wuensche" : "roadmap"} />
      </Seitenrahmen>
    );
  });
}
