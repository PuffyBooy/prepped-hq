import { Seitenrahmen } from "@/components/seitenrahmen";
import { SYMBOL, symbolSvg, alsDatenUrl, wortmarkeSvg } from "@/lib/logo";
import { markeSeite } from "@/lib/marke/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { MarkeSeite, type LogoDatei } from "./marke-seite";

export const metadata = { title: "Marken-Ordner" };
export const dynamic = "force-dynamic";

/**
 * Marken-Ordner (docs/SEITEN.md, Entwurf Marke.dc.html). Das Logo kommt aus lib/logo.ts (1:1 aus dem Prepped-Repo, nie nachgebaut).
 * Fotos und Videos hängen an einer Freigabe durch Alex; Externe sehen nur Freigegebenes (und nichts, das „nur intern“ ist).
 */
export default async function Marke({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const z = await seitenZugriff("marke");
  const daten = await markeSeite(z);
  const logos: LogoDatei[] = [
    { name: "Wortmarke", info: "Zeichen + „prepped“ · Website, Flyer, LinkedIn, Folien", datei: "prepped-wortmarke.svg", url: alsDatenUrl(wortmarkeSvg({ hoehe: 96 })), breite: 190 },
    { name: "Wortmarke schlicht", info: "ohne Funken · kleine Größen, Kopfzeilen", datei: "prepped-wortmarke-schlicht.svg", url: alsDatenUrl(wortmarkeSvg({ hoehe: 96, schlicht: true })), breite: 190 },
    { name: "Zeichen", info: "Quadrat 1:1 · App-Symbol, Profilbild, Wasserzeichen", datei: "prepped-zeichen.svg", url: alsDatenUrl(symbolSvg(SYMBOL, { groesse: 512 })), breite: 96 },
  ];
  return (
    <Seitenrahmen seite="Marken-Ordner">
      <MarkeSeite daten={daten} logos={logos} startTab={tab === "videos" ? "videos" : undefined} />
    </Seitenrahmen>
  );
}
