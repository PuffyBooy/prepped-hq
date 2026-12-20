"use client";

import { useEffect, useMemo, useState } from "react";
import { Leerzustand } from "@/components/leerzustand";
import { Status } from "@/components/status";
import { istKategorie, KATEGORIEN, kategorieName, PRIO_NAME, PRIOS, QUELLE_NAME, STATUS_NAME, wartezeitText, type GespraechStatus } from "@/lib/postfach-regeln";
import type { GespraechZeile, SeitenDaten } from "@/lib/postfach-typen";
import { sammelAendernAktion } from "./aktionen";
import { GespraechAnsicht } from "./gespraech";

type StatusFilter = "aktiv" | GespraechStatus | "alle";
const STATUS_ART = { offen: "aktiv", wartet: "warnung", erledigt: "ok" } as const;

/**
 * Eingang: links die Liste (Suche, eingeklappte Filter, Mehrfachauswahl), rechts das Gespräch. Höchstens zwei Spalten neben dem
 * Menü; Adressen von Absender:innen stehen in der Liste gekürzt (m•••@gmx.at).
 */
export function EingangTab({ daten, anfangGespraech, oeffneAeltestes, neuLaden }: { daten: SeitenDaten; anfangGespraech: string | null; oeffneAeltestes: number; neuLaden: () => Promise<void> }) {
  const [gewaehlt, setGewaehlt] = useState<string | null>(anfangGespraech);
  const [suche, setSuche] = useState("");
  const [filterAuf, setFilterAuf] = useState(false);
  const [kat, setKat] = useState("");
  const [prio, setPrio] = useState("");
  const [adresse, setAdresse] = useState("");
  const [status, setStatus] = useState<StatusFilter>("aktiv");
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  const [meldung, setMeldung] = useState<string | null>(null);

  const liste = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return daten.gespraeche.filter((g) =>
      (status === "alle" || (status === "aktiv" ? g.status !== "erledigt" : g.status === status))
      && (!kat || g.kategorie === kat) && (!prio || g.prio === prio) && (!adresse || (adresse === "prepped" ? g.adresseId === null : g.adresseId === adresse))
      && (!q || `${g.betreff} ${g.vonName} ${g.vorschau}`.toLowerCase().includes(q)),
    );
  }, [daten.gespraeche, suche, kat, prio, adresse, status]);

  // „Ältestes offenes öffnen“: das offene Gespräch mit der längsten Wartezeit
  useEffect(() => {
    if (!oeffneAeltestes) return;
    const offen = daten.gespraeche.filter((g) => g.status === "offen").sort((a, b) => a.letzterEingangAm.localeCompare(b.letzterEingangAm));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reaktion auf den Klick des Kopfzeilen-Knopfs
    setGewaehlt(offen[0]?.id ?? null);
    // nur auf den Klick reagieren, nicht auf neue Daten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oeffneAeltestes]);

  const aktiveFilter = [kat, prio, adresse].filter(Boolean).length + (status !== "aktiv" ? 1 : 0);
  const umschalten = (id: string) => setAuswahl((alt) => { const n = new Set(alt); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function sammeln(felder: { status?: "erledigt"; zustId?: string | null }) {
    const a = await sammelAendernAktion({ ids: [...auswahl], ...felder });
    setMeldung(a.ok ? null : a.fehler);
    if (a.ok) setAuswahl(new Set());
    await neuLaden();
  }

  const zurueck = () => { setSuche(""); setKat(""); setPrio(""); setAdresse(""); setStatus("aktiv"); };

  return (
    <div className="pf-eingang">
      <div className="pf-liste">
        <section className="flaeche" aria-label="Gespräche">
          <div className="pf-suche">
            <div className="suchzeile">
              <label className="nur-screenreader" htmlFor="pf-suche">Suche im Eingang</label>
              <input id="pf-suche" className="eing" type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suchen …" />
              <button type="button" className="kn" aria-expanded={filterAuf} onClick={() => setFilterAuf(!filterAuf)}>Filter{aktiveFilter ? ` (${aktiveFilter})` : ""}</button>
            </div>
            {filterAuf ? (
              <div className="filter-felder">
                <label className="pf-lb">Kategorie<select className="eing" value={kat} onChange={(e) => setKat(e.target.value)}><option value="">Alle</option>{KATEGORIEN.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
                <label className="pf-lb">Priorität<select className="eing" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">Alle</option>{PRIOS.map((p) => <option key={p} value={p}>{PRIO_NAME[p]}</option>)}</select></label>
                <label className="pf-lb">Adresse<select className="eing" value={adresse} onChange={(e) => setAdresse(e.target.value)}><option value="">Alle</option>{daten.eingangAdressen.map((a) => <option key={a.id} value={a.id}>{a.adresse}</option>)}<option value="prepped">Aus Prepped</option></select></label>
                <label className="pf-lb">Status<select className="eing" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}><option value="aktiv">Offen und wartend</option><option value="offen">{STATUS_NAME.offen}</option><option value="wartet">{STATUS_NAME.wartet}</option><option value="erledigt">{STATUS_NAME.erledigt}</option><option value="alle">Alle</option></select></label>
                <button type="button" className="kn" onClick={zurueck}>Zurücksetzen</button>
              </div>
            ) : null}
          </div>
          {meldung ? <div role="alert" className="meldung fehler-meldung" style={{ margin: 10 }}>{meldung}</div> : null}
          {auswahl.size > 0 && daten.darfSchreiben ? (
            <div className="pf-sammel" role="group" aria-label="Mehrfachauswahl">
              <strong>{auswahl.size} ausgewählt</strong>
              <label>Zuweisen an
                <select className="eing" value="" onChange={(e) => { if (e.target.value) void sammeln({ zustId: e.target.value === "niemand" ? null : e.target.value }); }}>
                  <option value="">wählen</option><option value="niemand">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <button type="button" className="kn" onClick={() => void sammeln({ status: "erledigt" })}>Als erledigt</button>
              <button type="button" className="kn" onClick={() => setAuswahl(new Set())}>Aufheben</button>
            </div>
          ) : null}
          {liste.length === 0 ? (
            <Leerzustand satz={daten.gespraeche.length === 0 ? "Noch keine Mail im Eingang." : "Keine Gespräche für diese Auswahl."} aktion={daten.gespraeche.length ? <button type="button" className="kn" onClick={zurueck}>Suche und Filter zurücksetzen</button> : undefined} />
          ) : (
            <ul className="pf-zeilen" aria-label="Gespräche">
              {liste.map((g) => <Zeile key={g.id} g={g} an={gewaehlt === g.id} markiert={auswahl.has(g.id)} auswaehlbar={daten.darfSchreiben} beiMarkieren={() => umschalten(g.id)} beiOeffnen={() => setGewaehlt(g.id)} />)}
            </ul>
          )}
        </section>
        <p className="nb pf-hinweis">{daten.preppedHinweis}</p>
      </div>
      <section aria-label="Gespräch" className="pf-detail">
        {gewaehlt && daten.gespraeche.some((g) => g.id === gewaehlt) ? (
          <GespraechAnsicht key={gewaehlt} id={gewaehlt} daten={daten} neuLaden={neuLaden} />
        ) : (
          <div className="flaeche"><Leerzustand satz="Kein Gespräch geöffnet." aktion={<button type="button" className="kn" onClick={() => { const o = daten.gespraeche.filter((g) => g.status === "offen").sort((a, b) => a.letzterEingangAm.localeCompare(b.letzterEingangAm))[0]; if (o) setGewaehlt(o.id); }}>Ältestes offenes öffnen</button>} /></div>
        )}
      </section>
    </div>
  );
}

function Zeile({ g, an, markiert, auswaehlbar, beiMarkieren, beiOeffnen }: { g: GespraechZeile; an: boolean; markiert: boolean; auswaehlbar: boolean; beiMarkieren: () => void; beiOeffnen: () => void }) {
  const name = g.vonName || g.vonKurz || QUELLE_NAME[g.quelle];
  return (
    <li className="pf-zeile" data-an={an} data-neu={g.status === "offen"}>
      {auswaehlbar ? <input type="checkbox" checked={markiert} onChange={beiMarkieren} aria-label={`Gespräch „${g.betreff}“ auswählen`} /> : null}
      <button type="button" className="pf-zeile-knopf" onClick={beiOeffnen} aria-current={an ? "true" : undefined}>
        <span className="pf-z1"><strong>{name}</strong>{g.status !== "erledigt" ? <span className="nb pf-warte" data-lang={g.wartetStunden >= 24}>{wartezeitText(g.wartetStunden)}</span> : null}</span>
        <span className="pf-z2">{g.betreff}</span>
        <span className="pf-z3 nb">{g.vorschau}</span>
        <span className="pf-z4 nb">
          {g.prio === "hoch" ? <span className="pf-hoch">Hoch · </span> : null}
          {[g.adresse ?? QUELLE_NAME[g.quelle], istKategorie(g.kategorie) ? kategorieName(g.kategorie) : "", g.zustName ?? "ohne Zuständige:n"].filter(Boolean).join(" · ")}
          {" "}<Status art={STATUS_ART[g.status]}>{STATUS_NAME[g.status]}</Status>
        </span>
      </button>
    </li>
  );
}
