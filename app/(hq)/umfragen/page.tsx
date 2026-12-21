import { InstallationsWahl } from "@/components/installations-wahl";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { mitGewaehlterInstallation } from "@/lib/installation-wahl";
import { seitenZugriff } from "@/lib/sitzung";
import { umfragenSeite } from "@/lib/umfragen/lesen";
import { UmfragenSeite } from "./umfragen-seite";

export const metadata = { title: "Umfragen" };
export const dynamic = "force-dynamic";

/**
 * Umfragen (docs/SEITEN.md, Entwurf Umfragen.dc.html). Umfragen und Antworten bleiben in Prepped. Zielgruppe ab 14, nur mit Zustimmung und anonym:
 * Das steht im Vertrag mit Prepped, in lib/umfragen/schreiben.ts und im Formular, nicht nur in einem Hinweis. Freitext sieht nur, wer „Umfragen“ voll hat.
 */
export default async function Umfragen() {
  return mitGewaehlterInstallation(async () => {
    const z = await seitenZugriff("umfragen");
    const daten = await umfragenSeite(z);
    return (
      <Seitenrahmen seite="Umfragen">
        <InstallationsWahl />
        <UmfragenSeite daten={daten} />
      </Seitenrahmen>
    );
  });
}
