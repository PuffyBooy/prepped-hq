import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { meldungenSeite } from "@/lib/meldungen/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { MeldungenSeite } from "./meldungen-seite";

export const metadata = { title: "Meldungen" };
export const dynamic = "force-dynamic";

/**
 * Meldungen & Moderation (docs/SEITEN.md, Entwurf Meldungen.dc.html). `seitenZugriff("meldungen")` lässt Rollen ohne das Recht gar nicht erst
 * in die Seite (403). Die Meldungen kommen live aus Prepped, das HQ zeigt nie einen Inhalt (nur Art, Grund, Rolle, Schule, Zeit).
 */
export default async function Meldungen() {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("meldungen");
    const daten = await meldungenSeite(z);
    return (
      <Seitenrahmen seite="Meldungen">
        <InstallationsWahl />
        <MeldungenSeite daten={daten} />
      </Seitenrahmen>
    );
  });
}
