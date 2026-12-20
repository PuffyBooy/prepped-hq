"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Seitenkopf } from "@/components/seitenkopf";
import { Tabs } from "@/components/tabs";
import { useKopfplatz } from "@/components/kopfplatz";
import { seitenSatz, wartezeitStunden } from "@/lib/postfach-regeln";
import type { SeitenDaten } from "@/lib/postfach-typen";
import { datenLadenAktion } from "./aktionen";
import { AdressenTab } from "./adressen-tab";
import { EingangTab } from "./eingang-tab";
import { FaqTab, ProtokollTab } from "./weitere-tabs";

type Tab = "eingang" | "adressen" | "faq" | "protokoll";

/**
 * Postfach (docs/SEITEN.md): höchstens vier Reiter. „Adressen & Signaturen“ und „Protokoll“ sehen nur Owner und Admin. Die EINE
 * Haupt-Aktion steht in der Kopfzeile („Ältestes offenes öffnen“ bzw. „Neue Adresse“). Der Server prüft jedes Recht bei jeder Aktion.
 * Alle 30 Sekunden holt die Seite den Stand neu (neue Mails kommen vom Worker).
 */
export function PostfachSeite({ start, anfangGespraech }: { start: SeitenDaten; anfangGespraech: string | null }) {
  const kopfplatz = useKopfplatz();
  const [daten, setDaten] = useState(start);
  const [tab, setTab] = useState<Tab>("eingang");
  const [oeffneAeltestes, setOeffneAeltestes] = useState(0);
  const [neueAdresse, setNeueAdresse] = useState(0);

  const laden = useCallback(async () => {
    const a = await datenLadenAktion();
    if (a.ok) setDaten((alt) => (JSON.stringify(alt) === JSON.stringify(a.daten) ? alt : a.daten));
  }, []);
  useEffect(() => {
    const t = setInterval(() => void laden(), 30_000);
    return () => clearInterval(t);
  }, [laden]);

  const tabs = useMemo(() => [
    { id: "eingang", name: "Eingang" },
    ...(daten.darfVerwalten ? [{ id: "adressen", name: "Adressen & Signaturen" }] : []),
    { id: "faq", name: "FAQ" },
    ...(daten.darfVerwalten ? [{ id: "protokoll", name: "Protokoll" }] : []),
  ], [daten.darfVerwalten]);

  const satz = useMemo(() => {
    const offen = daten.gespraeche.filter((g) => g.status === "offen");
    const aeltestes = offen.length ? Math.max(...offen.map((g) => wartezeitStunden(new Date(g.letzterEingangAm), new Date(daten.jetzt)))) : null;
    const wartet = daten.gespraeche.filter((g) => g.status === "wartet").length;
    return `${seitenSatz(offen.length, aeltestes)}${wartet ? ` ${wartet} warten auf Antwort.` : ""}`;
  }, [daten]);

  const haupt = tab === "eingang"
    ? <button type="button" className="kn voll" onClick={() => setOeffneAeltestes((n) => n + 1)}>Ältestes offenes öffnen</button>
    : tab === "adressen" && daten.darfVerwalten
      ? <button type="button" className="kn voll" aria-haspopup="dialog" onClick={() => setNeueAdresse((n) => n + 1)}>Neue Adresse</button>
      : null;

  return (
    <>
      {kopfplatz && haupt ? createPortal(haupt, kopfplatz) : null}
      <Seitenkopf titel="Postfach" satz={satz} />
      <Tabs tabs={tabs} aktiv={tab} beiWechsel={(id) => setTab(id as Tab)} label="Bereiche" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "eingang" ? <EingangTab daten={daten} anfangGespraech={anfangGespraech} oeffneAeltestes={oeffneAeltestes} neuLaden={laden} /> : null}
        {tab === "adressen" && daten.darfVerwalten ? <AdressenTab daten={daten} neuLaden={laden} neuAnzahl={neueAdresse} /> : null}
        {tab === "faq" ? <FaqTab /> : null}
        {tab === "protokoll" && daten.darfVerwalten ? <ProtokollTab daten={daten} /> : null}
      </div>
    </>
  );
}
