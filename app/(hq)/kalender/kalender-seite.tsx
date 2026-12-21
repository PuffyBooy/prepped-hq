"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ladeknopf } from "@/components/ladeknopf";
import { useKopfplatz } from "@/components/kopfplatz";
import { useMeldung } from "@/components/meldungen";
import { Seitenpanel } from "@/components/dialog";
import { Seitenkopf } from "@/components/seitenkopf";
import { Tabs } from "@/components/tabs";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { uhrzeit } from "@/lib/datum";
import {
  EBENE_INFO, EBENE_NAME, EBENEN, kalenderwoche, MONAT_NAME, monatsRaster, monatTitel, tagKurz, wochenTage, montagVon,
  type Ebene,
} from "@/lib/kalender-regeln";
import type { KalenderDaten, KalenderEintrag } from "@/lib/kalender-typen";
import { bereichLadenAktion, googleTrennenAktion } from "./aktionen";
import { Jahr } from "./jahr";
import { Monat } from "./monat";
import { TerminDialog, type DialogStart } from "./termin-dialog";
import { TerminPanel } from "./termin-panel";
import { Woche } from "./woche";

type Ansicht = "woche" | "monat" | "jahr";
const TABS = [
  { id: "woche", name: "Woche" },
  { id: "monat", name: "Monat" },
  { id: "jahr", name: "Jahr" },
];
const pad = (n: number) => String(n).padStart(2, "0");

function bereichFuer(ansicht: Ansicht, anker: string): { von: string; bis: string } {
  if (ansicht === "woche") { const t = wochenTage(anker); return { von: t[0] ?? anker, bis: t[6] ?? anker }; }
  if (ansicht === "monat") { const r = monatsRaster(Number(anker.slice(0, 4)), Number(anker.slice(5, 7))); return { von: r[0] ?? anker, bis: r[r.length - 1] ?? anker }; }
  return { von: `${anker.slice(0, 4)}-01-01`, bis: `${anker.slice(0, 4)}-12-31` };
}

const GOOGLE_MELDUNG: Record<string, { art: "ok" | "fehler"; text: string }> = {
  verbunden: { art: "ok", text: "Google Kalender ist verbunden. Der erste Abgleich läuft in den nächsten Minuten." },
  abgelehnt: { art: "fehler", text: "Die Verbindung wurde bei Google nicht erlaubt. Es wurde nichts gespeichert." },
  "nicht-eingerichtet": { art: "fehler", text: "Google ist am Server noch nicht eingerichtet." },
  "state-falsch": { art: "fehler", text: "Die Anmeldung bei Google ist abgelaufen oder ungültig. Bitte noch einmal versuchen." },
  "kein-recht": { art: "fehler", text: "Dafür hast du keine Berechtigung." },
  fehler: { art: "fehler", text: "Die Verbindung zu Google hat nicht geklappt. Bitte noch einmal versuchen." },
};

/**
 * Kalender (docs/SEITEN.md, Entwurf Kalender.dc.html): Woche, Monat und Jahr, Ebenen zum Ein- und Ausschalten, Termin-Panel,
 * die EINE Haupt-Aktion „+ Termin“ in der Kopfzeile. Welche Termine die Person sieht, bestimmt der Server; `darfSchreiben`
 * blendet nur Knöpfe aus, die ohnehin abgelehnt würden.
 */
export function KalenderSeite({
  start, startAnsicht, startAnker, startTermin, startDialog, googleHinweis,
}: { start: KalenderDaten; startAnsicht: Ansicht; startAnker: string; startTermin: string | null; startDialog: boolean; googleHinweis: string | null }) {
  const kopfplatz = useKopfplatz();
  const [daten, setDaten] = useState(start);
  const [satz, setSatz] = useState(start.satz);
  const [ansicht, setAnsicht] = useState<Ansicht>(startAnsicht);
  const [anker, setAnker] = useState(startAnker);
  const [an, setAn] = useState<Record<Ebene, boolean>>(() => Object.fromEntries(EBENEN.map((e) => [e, true])) as Record<Ebene, boolean>);
  const [ebenenOffen, setEbenenOffen] = useState(false);
  const [offen, setOffen] = useState<string | null>(() => start.eintraege.find((e) => e.id === startTermin)?.schluessel ?? null);
  const [dialog, setDialog] = useState<DialogStart | null>(startDialog ? { modus: "neu", datum: start.heute, start: "09:00", ende: "10:00" } : null);
  const meldung = useMeldung();
  const [trennt, setTrennt] = useState(false);
  const hinweisGezeigt = useRef(false);

  // Rückmeldung nach der Verbindung mit Google (?google=…) einmal in der Meldungsleiste zeigen
  useEffect(() => {
    if (hinweisGezeigt.current || !googleHinweis) return;
    hinweisGezeigt.current = true;
    const h = GOOGLE_MELDUNG[googleHinweis];
    if (h) meldung(h);
  }, [googleHinweis, meldung]);

  const bereich = useMemo(() => bereichFuer(ansicht, anker), [ansicht, anker]);
  const erster = useRef(true);

  const laden = useCallback(async (b: { von: string; bis: string }, mitSatz = false) => {
    const a = await bereichLadenAktion({ ...b, mitSatz });
    if (a.ok) {
      setDaten(a.daten);
      if (mitSatz) setSatz(a.daten.satz);
    } else meldung({ text: a.fehler, art: "fehler" });
  }, [meldung]);

  // Beim Blättern den passenden Zeitraum nachladen (das erste Mal steht er schon in `start`)
  useEffect(() => {
    if (erster.current) { erster.current = false; return; }
    void laden(bereich);
  }, [bereich, laden]);

  const neuLaden = () => laden(bereich, true);

  const sichtbar = useMemo(() => daten.eintraege.filter((e) => an[e.ebene]), [daten.eintraege, an]);
  const gewaehlt = offen ? daten.eintraege.find((e) => e.schluessel === offen) : undefined;
  const jahr = Number(anker.slice(0, 4)), monat = Number(anker.slice(5, 7));

  function blaettern(richtung: -1 | 1) {
    if (ansicht === "woche") setAnker(tageDazu(anker, 7 * richtung));
    else if (ansicht === "monat") setAnker(`${monat + richtung < 1 ? jahr - 1 : monat + richtung > 12 ? jahr + 1 : jahr}-${pad(monat + richtung < 1 ? 12 : monat + richtung > 12 ? 1 : monat + richtung)}-01`);
    else setAnker(`${jahr + richtung}-01-01`);
  }
  function wechseln(neu: Ansicht) {
    setAnsicht(neu);
    // Jahresplanung: Standard ist das Planungsjahr 2027 (docs/SEITEN.md), danach immer das laufende Jahr
    if (neu === "jahr") setAnker(`${Math.max(Number(daten.heute.slice(0, 4)), 2027)}-01-01`);
    if (neu === "monat") setAnker(ansicht === "jahr" ? anker : `${anker.slice(0, 7)}-01`);
    if (neu === "woche") setAnker(ansicht === "jahr" ? daten.heute : montagVon(anker.slice(0, 7) === daten.heute.slice(0, 7) ? daten.heute : anker));
  }
  const heute = () => setAnker(ansicht === "woche" ? daten.heute : ansicht === "monat" ? `${daten.heute.slice(0, 7)}-01` : `${Number(daten.heute.slice(0, 4))}-01-01`);

  const titel = ansicht === "woche"
    ? `KW ${kalenderwoche(anker)} · ${tagKurz(wochenTage(anker)[0] ?? anker)}–${tagKurz(wochenTage(anker)[6] ?? anker)}${wochenTage(anker)[6]?.slice(0, 4) ?? ""}`
    : ansicht === "monat" ? monatTitel(jahr, monat) : `Jahresplanung ${jahr}`;

  const zaehler = (e: Ebene) => daten.eintraege.filter((x) => x.ebene === e).length;
  const nAn = EBENEN.filter((e) => an[e]).length;

  const slotNeu = (tag: string, stunde: number) => setDialog({ modus: "neu", datum: tag, start: `${pad(stunde)}:00`, ende: `${pad(Math.min(stunde + 1, 23))}:${stunde + 1 > 23 ? "59" : "00"}` });
  const tagNeu = (tag: string) => setDialog({ modus: "neu", datum: tag, start: "09:00", ende: "10:00" });

  /** Ganze Seite wechseln (Weiterleitung zu Google), darum kein <Link> */
  const verbinden = () => {
    window.location.href = new URL("/api/google/start", window.location.origin).href;
  };

  async function trennen() {
    setTrennt(true);
    const a = await googleTrennenAktion();
    meldung(a.ok ? { text: "Google Kalender ist getrennt. Die gespiegelten Google-Termine sind aus dem HQ entfernt." } : { text: a.fehler, art: "fehler" });
    await neuLaden();
    setTrennt(false);
  }

  const g = daten.google;

  return (
    <>
      {kopfplatz && daten.darfSchreiben
        ? createPortal(<button type="button" className="kn voll" onClick={() => tagNeu(ansicht === "woche" ? daten.heute : anker.length === 10 && anker.slice(0, 7) === daten.heute.slice(0, 7) ? daten.heute : anker)} aria-haspopup="dialog">+ Termin</button>, kopfplatz)
        : null}
      <Seitenkopf titel="Kalender" satz={satz || "Termine, Fristen und Abwesenheiten des Teams."} />
      <Tabs tabs={TABS} aktiv={ansicht} beiWechsel={(id) => wechseln(id as Ansicht)} label="Ansicht" />

      <div className="kal-leiste">
        <button type="button" className="kn" onClick={() => blaettern(-1)} aria-label="Zurück">‹</button>
        <button type="button" className="kn" onClick={heute}>Heute</button>
        <button type="button" className="kn" onClick={() => blaettern(1)} aria-label="Weiter">›</button>
        <h2 aria-live="polite">{titel}</h2>
        <button type="button" className="kn" onClick={() => setEbenenOffen(!ebenenOffen)} aria-expanded={ebenenOffen} aria-controls="kal-ebenen">
          Ebenen ({nAn === EBENEN.length ? EBENEN.length : `${nAn} von ${EBENEN.length}`})
        </button>
      </div>

      {ebenenOffen ? (
        <section id="kal-ebenen" className="kal-ebenen" aria-label="Ebenen">
          <div className="kal-ebenen-liste">
            {EBENEN.map((e) => (
              <label key={e} className="kal-ebene">
                <input type="checkbox" checked={an[e]} onChange={() => setAn({ ...an, [e]: !an[e] })} />
                <span className="kal-punkt" data-ebene={e} aria-hidden="true" />
                <span>{EBENE_NAME[e]} {EBENE_INFO[e] ? <span className="nb">{EBENE_INFO[e]}</span> : null}</span>
                <span className="zahl">{zaehler(e)}</span>
              </label>
            ))}
          </div>
        </section>
      ) : null}

      <div className="kal-hinweis" role="note" aria-label="Google Kalender">
        {!g.eingerichtet ? (
          <>
            <strong>Google nicht eingerichtet.</strong>
            <span>Termine bleiben im HQ. Die Anbindung an Google Kalender richtet Alex einmal am Server ein (docs/BETRIEB.md).</span>
          </>
        ) : g.verbunden ? (
          <>
            <strong>Google Kalender {g.mail ?? ""} ist verbunden.</strong>
            <span>{g.letzterSync ? `Letzter Abgleich um ${uhrzeit(g.letzterSync)} Uhr.` : "Der erste Abgleich läuft gleich."} Das Team sieht private Google-Termine nur als „Beschäftigt“.</span>
            {g.fehler ? <span role="alert" className="kal-warn">{g.fehler} <button type="button" className="kn" style={{ height: 26 }} onClick={verbinden}>Neu verbinden</button></span> : null}
            {daten.darfSchreiben ? <Ladeknopf className="kn" style={{ height: 26 }} laedt={trennt} ladetext="Trennt …" onClick={() => void trennen()}>Google trennen</Ladeknopf> : null}
          </>
        ) : (
          <>
            <strong>Google Kalender ist nicht verbunden.</strong>
            <span>Verbinde deinen Kalender, damit HQ-Termine in Google stehen und umgekehrt.</span>
            {daten.darfSchreiben ? <button type="button" className="kn" style={{ height: 26 }} onClick={verbinden}>Mit Google verbinden</button> : null}
          </>
        )}
      </div>

      <div className="kal-inhalt" role="tabpanel" aria-labelledby={`tab-${ansicht}`}>
        {ansicht === "woche" ? (
          <Woche tage={wochenTage(anker)} eintraege={sichtbar} heute={daten.heute} schulePersonen={daten.schulePersonen} zeigeSchule={an.abwesenheit} darfSchreiben={daten.darfSchreiben} beiSlot={slotNeu} beiOeffnen={(e) => setOffen(e.schluessel)} />
        ) : null}
        {ansicht === "monat" ? (
          <Monat
            raster={monatsRaster(jahr, monat)} jahr={jahr} monat={monat} eintraege={sichtbar} heute={daten.heute} darfSchreiben={daten.darfSchreiben}
            beiTag={tagNeu} beiOeffnen={(e) => setOffen(e.schluessel)} beiMehr={(tag) => { setAnsicht("woche"); setAnker(tag); }}
          />
        ) : null}
        {ansicht === "jahr" ? (
          <Jahr jahr={jahr} eintraege={sichtbar} beiMonat={(m) => { setAnsicht("monat"); setAnker(`${jahr}-${pad(m)}-01`); }} beiOeffnen={(e) => setOffen(e.schluessel)} />
        ) : null}
        {sichtbar.length === 0 && daten.eintraege.length === 0 ? (
          <p className="nb" style={{ marginTop: 12 }}>
            In diesem Zeitraum gibt es keine Termine.{" "}
            {daten.darfSchreiben ? <button type="button" className="kn" onClick={() => tagNeu(daten.heute)}>Termin anlegen</button> : null}
          </p>
        ) : null}
        <p className="nb" style={{ marginTop: 12 }}>
          Die Ebene Releases bleibt leer, bis es dafür eine Quelle gibt (kommt mit den Releases). <Link href="/aufgaben">Alle Aufgaben</Link>
        </p>
      </div>

      <Seitenpanel offen={Boolean(gewaehlt)} beiSchliessen={() => setOffen(null)} titel={gewaehlt?.titel ?? "Termin"}>
        {gewaehlt ? (
          <TerminPanel
            key={gewaehlt.schluessel} eintrag={gewaehlt} personen={daten.personen} ich={daten.ich} darfAufgabe={daten.darfAufgabe}
            beiAendern={() => { setDialog({ modus: "aendern", eintrag: gewaehlt }); setOffen(null); }}
            beiGeaendert={() => void neuLaden()}
            beiGeloescht={() => { setOffen(null); meldung({ text: "Termin gelöscht." }); void neuLaden(); }}
          />
        ) : null}
      </Seitenpanel>

      <TerminDialog
        start={dialog} personen={daten.personen} schulePersonen={daten.schulePersonen} ich={daten.ich} beiSchliessen={() => setDialog(null)}
        beiGespeichert={(datum) => {
          setDialog(null);
          meldung({ text: "Termin gespeichert." });
          // zum gespeicherten Tag springen, damit man ihn sieht
          const b = bereich;
          if (datum < b.von || datum > b.bis) setAnker(ansicht === "monat" ? `${datum.slice(0, 7)}-01` : ansicht === "jahr" ? `${datum.slice(0, 4)}-01-01` : datum);
          else void neuLaden();
        }}
      />
      <span className="nur-screenreader" aria-hidden="true">{MONAT_NAME[monat - 1]}</span>
    </>
  );
}

export type { KalenderEintrag };
