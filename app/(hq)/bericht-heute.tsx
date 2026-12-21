import Link from "next/link";
import type { HeuteBericht } from "@/lib/bericht/heute";

/** Karte „Wochenbericht“ auf Heute: ein Satz und ein Knopf zu /bericht. Nur Status, keine Inhalte. Fehlt `daten`, gibt es keine Karte. */
export function BerichtHeute({ daten }: { daten: HeuteBericht | null }) {
  if (!daten) return null;
  return (
    <section className="flaeche" aria-labelledby="h-bericht">
      <div className="abschnitt-kopf">
        <h2 id="h-bericht">Wochenbericht</h2>
        <Link href={`/bericht?id=${daten.id}`} className="kn" style={{ height: 26 }}>Zum Bericht</Link>
      </div>
      <p style={{ margin: 0, padding: "10px 14px" }}>{daten.satz}</p>
    </section>
  );
}
