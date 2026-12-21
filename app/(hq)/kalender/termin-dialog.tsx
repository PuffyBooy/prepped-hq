"use client";

import { useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { Dialog } from "@/components/dialog";
import {
  ERINNERUNG_NAME, ERINNERUNGEN, EBENE_NAME, SCHULE_BIS, TERMIN_EBENEN, WIEDERHOLUNG, WIEDERHOLUNG_NAME, ueberschneidetSchule, wienerZeit,
  type Ebene, type Wiederholung,
} from "@/lib/kalender-regeln";
import type { KalenderEintrag, KalenderPerson } from "@/lib/kalender-typen";
import { terminAendernAktion, terminAnlegenAktion } from "./aktionen";

export type DialogStart =
  | { modus: "neu"; datum: string; start: string; ende: string }
  | { modus: "aendern"; eintrag: KalenderEintrag };

type Formular = {
  titel: string; datum: string; bisDatum: string; ganztag: boolean; start: string; ende: string; ebene: Ebene; wiederholung: Wiederholung;
  erinnerungMin: number; teilnehmer: string[]; notiz: string;
};

function formularAus(s: DialogStart, ich: string): Formular {
  if (s.modus === "neu") {
    return { titel: "", datum: s.datum, bisDatum: s.datum, ganztag: false, start: s.start, ende: s.ende, ebene: "team", wiederholung: "keine", erinnerungMin: 0, teilnehmer: [ich], notiz: "" };
  }
  const e = s.eintrag;
  return {
    titel: e.titel, datum: e.serieTagVon, bisDatum: e.serieTagBis, ganztag: e.ganztag, start: e.ganztag ? "09:00" : e.startUhr, ende: e.ganztag ? "10:00" : e.endeUhr,
    ebene: e.ebene === "google" ? "team" : e.ebene, wiederholung: e.wiederholung, erinnerungMin: e.erinnerungMin, teilnehmer: e.teilnehmer.map((p) => p.id), notiz: e.notiz,
  };
}

/**
 * Neuer Termin / Termin bearbeiten (docs/SEITEN.md: Titel, Datum, Start, Ende, Ebene, Wiederholung, Erinnerung, Notiz, dazu
 * Teilnehmer). Die Warnung zur Schulzeit kommt sofort beim Eintippen, der Termin lässt sich trotzdem speichern.
 */
export function TerminDialog({
  start, personen, schulePersonen, ich, beiSchliessen, beiGespeichert,
}: { start: DialogStart | null; personen: KalenderPerson[]; schulePersonen: KalenderPerson[]; ich: string; beiSchliessen: () => void; beiGespeichert: (datum: string) => void }) {
  return (
    <Dialog offen={start !== null} beiSchliessen={beiSchliessen} titel={start?.modus === "aendern" ? "Termin bearbeiten" : "Neuer Termin"}>
      {start ? <Inhalt key={start.modus === "neu" ? `neu-${start.datum}-${start.start}` : start.eintrag.schluessel} start={start} personen={personen} schulePersonen={schulePersonen} ich={ich} beiSchliessen={beiSchliessen} beiGespeichert={beiGespeichert} /> : null}
    </Dialog>
  );
}

function Inhalt({
  start, personen, schulePersonen, ich, beiSchliessen, beiGespeichert,
}: { start: DialogStart; personen: KalenderPerson[]; schulePersonen: KalenderPerson[]; ich: string; beiSchliessen: () => void; beiGespeichert: (datum: string) => void }) {
  const [f, setF] = useState<Formular>(() => formularAus(start, ich));
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const aendern = start.modus === "aendern";
  const setze = <K extends keyof Formular>(k: K, v: Formular[K]) => setF((alt) => ({ ...alt, [k]: v }));

  // Warnung: Ist jemand dabei, der um diese Zeit in der Schule ist?
  const schuleDabei = schulePersonen.filter((s) => f.teilnehmer.includes(s.id));
  let schuleWarnung = false;
  if (!f.ganztag && f.datum && f.start && f.ende && schuleDabei.length > 0) {
    const letzter = f.bisDatum && f.bisDatum >= f.datum && aendern && start.eintrag.serieTagBis !== start.eintrag.serieTagVon ? f.bisDatum : f.datum;
    const von = wienerZeit(f.datum, f.start), bis = wienerZeit(letzter, f.ende);
    schuleWarnung = bis > von && ueberschneidetSchule(von, bis, false);
  }

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setLaeuft(true);
    const mehrtaegig = aendern && start.eintrag.serieTagBis !== start.eintrag.serieTagVon;
    const termin = {
      titel: f.titel, datum: f.datum, bisDatum: f.ganztag || mehrtaegig ? f.bisDatum || f.datum : null, ganztag: f.ganztag,
      start: f.ganztag ? null : f.start, ende: f.ganztag ? null : f.ende, ebene: f.ebene, wiederholung: f.wiederholung,
      erinnerungMin: f.erinnerungMin, teilnehmer: f.teilnehmer, notiz: f.notiz,
    };
    const a = aendern ? await terminAendernAktion({ id: start.eintrag.id, termin }) : await terminAnlegenAktion(termin);
    setLaeuft(false);
    if (!a.ok) return setFehler(a.fehler);
    beiGespeichert(f.datum);
  }

  const schalten = (id: string) => setze("teilnehmer", f.teilnehmer.includes(id) ? f.teilnehmer.filter((x) => x !== id) : [...f.teilnehmer, id]);

  return (
    <form onSubmit={speichern} noValidate className="feld kal-dialog" aria-label={aendern ? "Termin bearbeiten" : "Neuer Termin"}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label htmlFor="kt-titel">Titel</label>
      <input id="kt-titel" className="eing" value={f.titel} onChange={(e) => setze("titel", e.target.value)} maxLength={160} placeholder="z. B. Call mit Partnerschule" data-autofokus />
      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
        <input type="checkbox" checked={f.ganztag} onChange={(e) => setze("ganztag", e.target.checked)} style={{ accentColor: "var(--tx)" }} /> Ganztägig
      </label>
      <div className="kal-reihe-felder">
        <div style={{ flex: "2 1 150px" }}>
          <label htmlFor="kt-datum">Datum</label>
          <input id="kt-datum" type="date" className="eing" value={f.datum} onChange={(e) => setF((alt) => ({ ...alt, datum: e.target.value, bisDatum: alt.bisDatum < e.target.value ? e.target.value : alt.bisDatum }))} />
        </div>
        {f.ganztag ? (
          <div style={{ flex: "2 1 150px" }}>
            <label htmlFor="kt-bis">Bis (eingeschlossen)</label>
            <input id="kt-bis" type="date" className="eing" value={f.bisDatum} min={f.datum} onChange={(e) => setze("bisDatum", e.target.value)} />
          </div>
        ) : (
          <>
            <div style={{ flex: "1 1 90px" }}>
              <label htmlFor="kt-start">Start</label>
              <input id="kt-start" type="time" className="eing" value={f.start} onChange={(e) => setze("start", e.target.value)} />
            </div>
            <div style={{ flex: "1 1 90px" }}>
              <label htmlFor="kt-ende">Ende</label>
              <input id="kt-ende" type="time" className="eing" value={f.ende} onChange={(e) => setze("ende", e.target.value)} />
            </div>
          </>
        )}
      </div>
      {schuleWarnung ? (
        <p role="status" className="kal-warn" style={{ margin: 0, fontSize: 12 }}>
          Achtung: {schuleDabei.map((s) => s.name.split(/\s+/)[0]).join(" und ")} {schuleDabei.length > 1 ? "sind" : "ist"} zu dieser Zeit in der Schule (Mo–Fr bis {SCHULE_BIS}). Speichern geht trotzdem.
        </p>
      ) : null}
      <fieldset>
        <legend className="nb" style={{ padding: "0 4px" }}>Teilnehmer</legend>
        {personen.length === 0 ? <span className="nb">Niemand auswählbar.</span> : null}
        {personen.map((p) => (
          <label key={p.id}>
            <input type="checkbox" checked={f.teilnehmer.includes(p.id)} onChange={() => schalten(p.id)} style={{ accentColor: "var(--tx)" }} /> {p.name}
          </label>
        ))}
      </fieldset>
      <div className="kal-reihe-felder">
        <div>
          <label htmlFor="kt-ebene">Ebene</label>
          <select id="kt-ebene" className="eing" value={f.ebene} onChange={(e) => setze("ebene", e.target.value as Ebene)}>
            {TERMIN_EBENEN.map((x) => <option key={x} value={x}>{EBENE_NAME[x]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="kt-wdh">Wiederholung</label>
          <select id="kt-wdh" className="eing" value={f.wiederholung} onChange={(e) => setze("wiederholung", e.target.value as Wiederholung)}>
            {WIEDERHOLUNG.map((x) => <option key={x} value={x}>{WIEDERHOLUNG_NAME[x]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="kt-erin">Erinnerung</label>
          <select id="kt-erin" className="eing" value={f.erinnerungMin} onChange={(e) => setze("erinnerungMin", Number(e.target.value))}>
            {ERINNERUNGEN.map((x) => <option key={x} value={x}>{ERINNERUNG_NAME[x]}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="kt-notiz">Notiz</label>
      <textarea id="kt-notiz" value={f.notiz} onChange={(e) => setze("notiz", e.target.value)} rows={3} maxLength={5000} placeholder="Ort, Link, Agenda" />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
        <button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button>
        <Ladeknopf type="submit" className="kn voll" laedt={laeuft} ladetext="Speichert …">{aendern ? "Änderungen speichern" : "Termin speichern"}</Ladeknopf>
      </div>
    </form>
  );
}
