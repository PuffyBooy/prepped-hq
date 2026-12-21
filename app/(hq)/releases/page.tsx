import { Seitenrahmen } from "@/components/seitenrahmen";
import { releaseSeite } from "@/lib/releases/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { ReleasesSeite } from "./releases-seite";

export const metadata = { title: "Releases" };
export const dynamic = "force-dynamic";

/**
 * Releases (docs/SEITEN.md, Entwurf Releases.dc.html): gemergte Änderungen aus GitHub (PuffyBooy/Prepped, nur lesen) mit Bereich und
 * Changelog-Text. Gepostet wird nur auf Knopfdruck mit Bestätigung: in #releases, oder als ENTWURF im Social-Planer.
 */
export default async function Releases() {
  const z = await seitenZugriff("releases");
  const daten = await releaseSeite(z);
  return (
    <Seitenrahmen seite="Releases">
      <ReleasesSeite daten={daten} />
    </Seitenrahmen>
  );
}
