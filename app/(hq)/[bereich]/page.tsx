import { notFound } from "next/navigation";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { punktVon } from "@/lib/menue";
import { seitenZugriff } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

/**
 * Platzhalter für Bereiche, die in einer späteren Etappe gebaut werden. Wichtig: Auch die Platzhalter prüfen das
 * Recht am Server. Sarah (Extern) bekommt bei direktem Aufruf von /chat „Kein Zugriff“ (403), nicht „kommt bald“.
 */
export default async function Platzhalter({ params }: { params: Promise<{ bereich: string }> }) {
  const { bereich } = await params;
  const punkt = punktVon(bereich);
  if (!punkt || punkt.bereit) notFound();
  await seitenZugriff(bereich);
  return (
    <Seitenrahmen seite={punkt.name}>
      <Seitenkopf titel={punkt.name} satz={`Diese Seite kommt in Etappe ${punkt.etappe}.`} />
      <div className="inhalt">
        <div className="flaeche">
          <Leerzustand satz="Hier gibt es noch nichts zu sehen." />
        </div>
      </div>
    </Seitenrahmen>
  );
}
