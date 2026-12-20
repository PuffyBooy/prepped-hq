import { Seitenrahmen } from "@/components/seitenrahmen";
import { berichtSeite } from "@/lib/bericht/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { BerichtSeite } from "./bericht-seite";

export const metadata = { title: "Wochenbericht" };
export const dynamic = "force-dynamic";

const erstes = (w: string | string[] | undefined) => (Array.isArray(w) ? w[0] : w);

/**
 * Wochenbericht (docs/SEITEN.md, Entwurf Bericht.dc.html): Der Entwurf entsteht automatisch (Standard Montag 7:30) aus einer festen
 * Vorlage ohne KI. Alex prüft und sendet ihn (Mail an das Team, #general, Druckansicht). Es gehen nur Summen raus, nie Namen von Schüler:innen.
 * `?id=…` wählt einen Bericht, sonst der neueste.
 */
export default async function Wochenbericht({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const z = await seitenZugriff("bericht");
  const sp = await searchParams;
  const daten = await berichtSeite(z, { id: erstes(sp.id) });
  return (
    <Seitenrahmen seite="Wochenbericht">
      <BerichtSeite daten={daten} />
    </Seitenrahmen>
  );
}
