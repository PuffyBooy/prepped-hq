import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { datenschutzSeite, kontenSeite } from "@/lib/nutzer/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { NutzerSeite } from "./nutzer-seite";

export const metadata = { title: "Prepped-Nutzer" };
export const dynamic = "force-dynamic";

const wert = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Prepped-Nutzer (docs/SEITEN.md, Entwurf Nutzer.dc.html). `seitenZugriff("nutzer")` lässt die Rolle Social Media gar nicht erst in
 * die Seite (403): Sie bekommt keine einzige Konto-Zeile. Die Listen kommen live von Prepped; das HQ speichert davon nichts.
 */
export default async function Nutzer({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("nutzer");
    const sp = await searchParams;
    const roh = Object.fromEntries(["suche", "rolle", "alter", "status", "schulform", "sortierung", "seite"].map((k) => [k, wert(sp[k])]));
    const [konten, datenschutz] = await Promise.all([kontenSeite(z, roh), datenschutzSeite(z)]);
    return (
      <Seitenrahmen seite="Prepped-Nutzer">
        <InstallationsWahl />
        <NutzerSeite konten={konten} datenschutz={datenschutz} filter={roh} anfangTab={wert(sp.tab) === "datenschutz" ? "datenschutz" : "konten"} />
      </Seitenrahmen>
    );
  });
}
