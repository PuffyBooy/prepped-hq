"use client";

import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Seitenpanel } from "@/components/dialog";
import { Seitenkopf } from "@/components/seitenkopf";
import { Tabs } from "@/components/tabs";
import { useKopfplatz } from "@/components/kopfplatz";
import { LEISTE_TAGE, NAHE_TAGE, seitenSatz, tageBis, type AntragStatus } from "@/lib/fristen-regeln";
import type { SeitenDaten } from "@/lib/fristen-typen";
import { antragAendernAktion, antragStatusAktion, datenLadenAktion, ideeVerwerfenAktion, fristAendernAktion } from "./aktionen";
import { AntraegeTab } from "./antraege-tab";
import { FristenLeiste } from "./fristen-leiste";
import { IdeenTab } from "./ideen-tab";
import { NeuDialog } from "./neu-dialog";
import { Panel } from "./panel";

type Tab = "fristen" | "antraege" | "ideen";
const TABS = [
  { id: "fristen", name: "Fristen" },
  { id: "antraege", name: "Anträge" },
  { id: "ideen", name: "Ideen" },
];

/**
 * Förderungen & Fristen (docs/SEITEN.md): drei Reiter (Fristen der nächsten 90 Tage, Anträge, Ideen), Details im Seitenpanel,
 * die EINE Haupt-Aktion „+ Frist / Antrag“ in der Kopfzeile. Rechte prüft der Server bei jeder Aktion; `darfSchreiben`
 * blendet nur Knöpfe aus, die ohnehin abgelehnt würden.
 */
export function FoerderungenSeite({ start, anfangAntrag, darfWissen }: { start: SeitenDaten; anfangAntrag: string | null; darfWissen: boolean }) {
  const kopfplatz = useKopfplatz();
  const [daten, setDaten] = useState(start);
  const [tab, setTab] = useState<Tab>(anfangAntrag ? "antraege" : "fristen");
  const [offen, setOffen] = useState<{ art: "antrag" | "frist"; id: string } | null>(anfangAntrag ? { art: "antrag", id: anfangAntrag } : null);
  const [neu, setNeu] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const a = await datenLadenAktion();
    if (a.ok) setDaten((alt) => (JSON.stringify(alt) === JSON.stringify(a.daten) ? alt : a.daten));
  }, []);

  const { heute, fristen, antraege, personen, darfSchreiben } = daten;
  const satz = useMemo(
    () => seitenSatz(
      fristen.filter((f) => f.datum >= heute && tageBis(heute, f.datum) <= NAHE_TAGE).length,
      fristen.filter((f) => f.datum < heute).length,
      antraege.filter((a) => a.status === "in_arbeit").length,
    ),
    [fristen, antraege, heute],
  );

  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>) {
    const a = await f();
    setMeldung(a.ok ? null : (a.fehler ?? "Das hat nicht geklappt."));
    await laden();
  }
  const status = (id: string, nach: AntragStatus) => los(() => antragStatusAktion({ id, status: nach }));
  const erinnern = (id: string, tage: number[]) => los(() => fristAendernAktion({ id, erinnernTage: tage }));

  const antrag = offen?.art === "antrag" ? antraege.find((a) => a.id === offen.id) : undefined;
  const frist = offen?.art === "frist" ? fristen.find((f) => f.id === offen.id) : undefined;

  return (
    <>
      {kopfplatz && darfSchreiben
        ? createPortal(<button type="button" className="kn voll" onClick={() => setNeu(true)} aria-haspopup="dialog">+ Frist / Antrag</button>, kopfplatz)
        : null}
      <Seitenkopf titel="Förderungen & Fristen" satz={satz} />
      <Tabs tabs={TABS} aktiv={tab} beiWechsel={(id) => setTab(id as Tab)} label="Ansicht" />
      {meldung ? <div role="alert" className="meldung fehler-meldung" style={{ margin: "12px 24px 0" }}>{meldung}</div> : null}

      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "fristen" ? (
          <FristenLeiste
            fristen={fristen} heute={heute} darfSchreiben={darfSchreiben}
            beiOeffnen={(f) => setOffen(f.antragId ? { art: "antrag", id: f.antragId } : { art: "frist", id: f.id })}
            beiErinnern={(id, tage) => void erinnern(id, tage)}
            beiNeu={() => setNeu(true)}
          />
        ) : null}
        {tab === "antraege" ? (
          <AntraegeTab antraege={antraege} heute={heute} darfSchreiben={darfSchreiben} beiOeffnen={(id) => setOffen({ art: "antrag", id })} beiStatus={(id, nach) => void status(id, nach)} />
        ) : null}
        {tab === "ideen" ? (
          <IdeenTab
            ideen={antraege.filter((a) => a.status === "idee")} darfSchreiben={darfSchreiben}
            beiOeffnen={(id) => setOffen({ art: "antrag", id })}
            beiStarten={(id) => void status(id, "in_arbeit")}
            beiVerwerfen={(id) => void los(() => ideeVerwerfenAktion({ id }))}
            beiNeu={() => setNeu(true)}
          />
        ) : null}
        <p className="nb" style={{ margin: "0 24px 24px", maxWidth: 920 }}>
          Zeigt die nächsten {LEISTE_TAGE} Tage. Erinnerungen kommen 7 und 1 Tag vorher in Heute und als Benachrichtigung.
          Programmnamen, Beträge und Fristen vor Einreichung prüfen.
        </p>
      </div>

      <Seitenpanel offen={offen !== null} beiSchliessen={() => setOffen(null)} titel={offen?.art === "frist" ? "Frist" : "Antrag"}>
        {offen && (antrag || frist) ? (
          <Panel
            key={offen.id}
            antrag={antrag}
            frist={frist}
            personen={personen}
            darfSchreiben={darfSchreiben}
            darfWissen={darfWissen}
            beiAntragFeld={(f) => los(() => antragAendernAktion(f))}
            beiStatus={(nach) => (antrag ? status(antrag.id, nach) : Promise.resolve())}
            beiFristFeld={(f) => los(() => fristAendernAktion(f))}
            beiWeg={() => { setOffen(null); void laden(); }}
          />
        ) : offen ? <p className="nb">Diesen Eintrag gibt es nicht mehr oder er steht nicht in der Liste.</p> : null}
      </Seitenpanel>

      <NeuDialog offen={neu} beiSchliessen={() => setNeu(false)} personen={personen} ich={daten.ich} beiAngelegt={(zeigeTab) => { setNeu(false); if (zeigeTab) setTab(zeigeTab); void laden(); }} />
    </>
  );
}
