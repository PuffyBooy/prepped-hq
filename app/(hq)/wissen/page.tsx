import { Seitenrahmen } from "@/components/seitenrahmen";
import { seitenZugriff } from "@/lib/sitzung";
import { wissenSeiteLesen } from "@/lib/wissen/lesen";
import { WissenSeite } from "./wissen-seite";

export const metadata = { title: "Wissen" };
export const dynamic = "force-dynamic";

const erstes = (w: string | string[] | undefined) => (Array.isArray(w) ? w[0] : w);

/**
 * Wissen (docs/SEITEN.md, Entwurf Wissen.dc.html): Seiten in Markdown mit Bereichen, Verlauf, [[Verknüpfungen]] und Kommentaren.
 * `?seite=<Kurzname>` öffnet eine Seite, `?q=…` sucht in Titel und Inhalt. Wer eine Seite nicht sehen darf, bekommt dieselbe
 * Antwort wie bei einer Seite, die es nicht gibt.
 */
export default async function Wissen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const z = await seitenZugriff("wissen");
  const sp = await searchParams;
  const daten = await wissenSeiteLesen(z, { seite: erstes(sp.seite), suche: erstes(sp.q) });
  return (
    <Seitenrahmen seite="Wissen">
      <WissenSeite key={daten.aktiv?.id ?? "-"} daten={daten} nichtGefunden={Boolean(erstes(sp.seite)) && !daten.aktiv} />
    </Seitenrahmen>
  );
}
