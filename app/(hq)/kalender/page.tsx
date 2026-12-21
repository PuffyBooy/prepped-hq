import { z } from "zod";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { SeitenHinweisServer } from "@/components/seiten-hinweis-server";
import { datenLesen } from "@/lib/kalender/lesen";
import { monatsRaster, tagVon, wochenTage } from "@/lib/kalender-regeln";
import { seitenZugriff } from "@/lib/sitzung";
import { KalenderSeite } from "./kalender-seite";

export const metadata = { title: "Kalender" };
export const dynamic = "force-dynamic";

const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s)).optional().catch(undefined);
const ansichtSchema = z.enum(["woche", "monat", "jahr"]).optional().catch(undefined);
const uuid = z.string().uuid().optional().catch(undefined);

/**
 * Kalender (docs/SEITEN.md, Entwurf Kalender.dc.html). Die Seite lädt den Zeitraum, den man sieht; alles Weitere geht per
 * Server-Action. Aus einer Erinnerung kommt man mit ?termin=…&tag=… direkt zum Panel, aus „+ Neu“ in Heute mit ?neu=1 zum
 * Dialog; ?google=… ist die Rückmeldung nach der Verbindung mit Google.
 */
export default async function Kalender({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await seitenZugriff("kalender");
  const sp = await searchParams;
  const jetzt = new Date();
  const heute = tagVon(jetzt);
  const ansicht = ansichtSchema.parse(sp.ansicht) ?? "woche";
  const anker = tag.parse(sp.tag) ?? heute;
  const ankerFuerAnsicht = ansicht === "jahr" ? `${anker.slice(0, 4)}-01-01` : ansicht === "monat" ? `${anker.slice(0, 7)}-01` : anker;
  const raster = ansicht === "woche" ? wochenTage(ankerFuerAnsicht) : ansicht === "monat" ? monatsRaster(Number(anker.slice(0, 4)), Number(anker.slice(5, 7))) : [`${anker.slice(0, 4)}-01-01`, `${anker.slice(0, 4)}-12-31`];
  const von = raster[0] ?? heute, bis = raster[raster.length - 1] ?? heute;
  const daten = await datenLesen(person, von, bis, jetzt, true);
  const google = typeof sp.google === "string" ? sp.google : null;
  return (
    <Seitenrahmen seite="Kalender">
      <SeitenHinweisServer seite="kalender" kontoId={person.konto.id} />
      <KalenderSeite
        key={`${ansicht}-${ankerFuerAnsicht}`}
        start={daten} startAnsicht={ansicht} startAnker={ankerFuerAnsicht}
        startTermin={uuid.parse(sp.termin) ?? null} startDialog={sp.neu === "1" && daten.darfSchreiben} googleHinweis={google}
      />
    </Seitenrahmen>
  );
}
