import { z } from "zod";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { darf } from "@/lib/rechte";
import { datenLesen } from "@/lib/fristen/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { FoerderungenSeite } from "./foerderungen-seite";

export const metadata = { title: "Förderungen & Fristen" };
export const dynamic = "force-dynamic";

const uuid = z.string().uuid().optional().catch(undefined);

/**
 * Förderungen & Fristen (docs/SEITEN.md, Entwurf Foerderungen.dc.html). Die Seite lädt, was die Person sehen darf; alles
 * Weitere geht per Server-Action. Aus einer Erinnerung kommt man mit ?antrag=… direkt zum Panel des Antrags.
 */
export default async function Foerderungen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await seitenZugriff("foerderungen");
  const sp = await searchParams;
  const daten = await datenLesen(person);
  const gewuenscht = uuid.parse(sp.antrag);
  const anfang = gewuenscht && daten.antraege.some((a) => a.id === gewuenscht) ? gewuenscht : null;
  return (
    <Seitenrahmen seite="Förderungen & Fristen">
      <FoerderungenSeite key={anfang ?? "-"} start={daten} anfangAntrag={anfang} darfWissen={darf(person, "wissen", "lesen")} />
    </Seitenrahmen>
  );
}
