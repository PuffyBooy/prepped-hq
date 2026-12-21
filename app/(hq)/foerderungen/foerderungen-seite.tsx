"use client";

import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Seitenpanel } from "@/components/dialog";
import { useMeldung } from "@/components/meldungen";
import { Seitenkopf } from "@/components/seitenkopf";
import { Tabs } from "@/components/tabs";
import { useKopfplatz } from "@/components/kopfplatz";
import { ANTRAG_STATUS_NAME, LEISTE_TAGE, NAHE_TAGE, seitenSatz, tageBis, type AntragStatus } from "@/lib/fristen-regeln";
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
  const meldung = useMeldung();
  const [laeuft, setLaeuft] = useState<string | null>(null);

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

  type Ok = { text: string; rueckgaengig?: () => Promise<{ ok: boolean; fehler?: string }> };
  /** Führt eine Aktion aus. Fehler und (optional) Erfolg mit „Rückgängig“ kommen in die Meldungsleiste; `key` markiert den laufenden Knopf. */
  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>, ok?: Ok, key?: string) {
    if (key) setLaeuft(key);
    let a: { ok: boolean; fehler?: string };
    try {
      a = await f();
    } finally {
      setLaeuft(null);
    }
    if (!a.ok) meldung({ text: a.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
    else if (ok) {
      const rueck = ok.rueckgaengig;
      meldung({ text: ok.text, rueckgaengig: rueck ? async () => { const z = await rueck(); await laden(); return z; } : undefined });
    }
    await laden();
  }
  async function status(id: string, nach: AntragStatus) {
    const a = await antragStatusAktion({ id, status: nach });
    if (!a.ok) meldung({ text: a.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
    else {
      const von = a.von;
      meldung({
        text: `Status: ${ANTRAG_STATUS_NAME[nach]}.`,
        rueckgaengig: async () => { const z = await antragStatusAktion({ id, status: von }); await laden(); return z; },
      });
    }
    await laden();
  }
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
            beiStarten={(id) => void los(async () => { await status(id, "in_arbeit"); return { ok: true }; }, undefined, `starten-${id}`)}
            beiVerwerfen={(id) => void los(() => ideeVerwerfenAktion({ id }), { text: "Idee verworfen." }, `verwerfen-${id}`)}
            laeuft={laeuft}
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
            beiFristFeld={(f) => los(() => fristAendernAktion(f), f.erledigt === true && typeof f.id === "string"
              ? { text: "Frist als erledigt markiert.", rueckgaengig: () => fristAendernAktion({ id: f.id, erledigt: false }) }
              : undefined)}
            beiWeg={(text) => { setOffen(null); if (text) meldung({ text }); void laden(); }}
          />
        ) : offen ? <p className="nb">Diesen Eintrag gibt es nicht mehr oder er steht nicht in der Liste.</p> : null}
      </Seitenpanel>

      <NeuDialog offen={neu} beiSchliessen={() => setNeu(false)} personen={personen} ich={daten.ich} beiAngelegt={(zeigeTab) => { setNeu(false); if (zeigeTab) setTab(zeigeTab); meldung({ text: zeigeTab === "fristen" ? "Frist angelegt." : zeigeTab === "antraege" ? "Antrag angelegt." : "Idee angelegt." }); void laden(); }} />
    </>
  );
}
