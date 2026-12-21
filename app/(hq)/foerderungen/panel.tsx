"use client";

import { useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { Status } from "@/components/status";
import {
  ANTRAG_ART, ANTRAG_ART_NAME, ANTRAG_STATUS_ART, ANTRAG_STATUS_NAME, erlaubteUebergaenge, fortschritt, hatErinnerung, MAX_UNTERLAGEN, type AntragArt, type AntragStatus,
} from "@/lib/fristen-regeln";
import type { AntragZeile, FristZeile, PersonFrist } from "@/lib/fristen-typen";
import { antragLoeschenAktion, fristLoeschenAktion } from "./aktionen";

type Antwort = Promise<void>;

/**
 * Inhalt des Seitenpanels. Für einen Antrag: Status, Verantwortlich, Frist und Erinnerungen, Betrag und Ergebnis, Unterlagen
 * (Checkliste), Notizen. Für eine einzelne Frist: Titel, Datum, Verantwortlich, Erinnerungen, erledigt. Ohne Recht „Förderungen“
 * (voll) sind alle Felder gesperrt; der Server lehnt Änderungen ohnehin ab.
 */
export function Panel({
  antrag, frist, personen, darfSchreiben, darfWissen, beiAntragFeld, beiStatus, beiFristFeld, beiWeg,
}: {
  antrag?: AntragZeile; frist?: FristZeile; personen: PersonFrist[]; darfSchreiben: boolean; darfWissen: boolean;
  beiAntragFeld: (f: Record<string, unknown>) => Antwort; beiStatus: (nach: AntragStatus) => Antwort;
  beiFristFeld: (f: Record<string, unknown>) => Antwort; beiWeg: (text?: string) => void;
}) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [sicher, setSicher] = useState(false);
  const [lauf, setLauf] = useState<string | null>(null);
  const [neueUnterlage, setNeueUnterlage] = useState("");
  const [betrag, setBetrag] = useState(antrag?.betrag ?? "");
  const [ergebnis, setErgebnis] = useState(antrag?.ergebnis ?? "");
  const [notizen, setNotizen] = useState(antrag?.notizen ?? "");
  const [titel, setTitel] = useState(antrag?.programm ?? frist?.titel ?? "");
  const [fristTitel, setFristTitel] = useState(antrag?.fristTitel ?? "");

  async function loeschen(f: () => Promise<{ ok: boolean; fehler?: string }>, text: string) {
    setLauf("loeschen");
    const a = await f().finally(() => setLauf(null));
    if (a.ok) beiWeg(text);
    else setFehler(a.fehler ?? "Das hat nicht geklappt.");
  }

  const werFeld = (wert: string | null, setzen: (v: string | null) => Antwort) => (
    <div className="feld" style={{ flex: "1 1 160px" }}>
      <label htmlFor="p-wer">Verantwortlich</label>
      <select id="p-wer" className="eing" value={wert ?? ""} disabled={!darfSchreiben} onChange={(e) => void setzen(e.target.value || null)}>
        <option value="">Niemand</option>
        {personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        {wert && !personen.some((p) => p.id === wert) ? <option value={wert}>(Person ohne Zugang)</option> : null}
      </select>
    </div>
  );

  const erinnern = (tage: number[], setzen: (t: number[]) => Antwort) => (
    <div className="fr-erinnern" style={{ flex: "1 1 100%" }}>
      {[7, 1].map((n) => (
        <label key={n}>
          <input type="checkbox" checked={hatErinnerung(tage, n)} disabled={!darfSchreiben} onChange={(e) => void setzen([...tage.filter((x) => x !== n), ...(e.target.checked ? [n] : [])])} />
          {n === 7 ? "Erinnerung 7 Tage vorher" : "1 Tag vorher"}
        </label>
      ))}
    </div>
  );

  if (frist && !antrag) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
        <div className="feld">
          <label htmlFor="p-titel">Was ist fällig</label>
          <input id="p-titel" className="eing" value={titel} disabled={!darfSchreiben} maxLength={160} onChange={(e) => setTitel(e.target.value)} onBlur={() => { if (titel.trim() && titel.trim() !== frist.titel) void beiFristFeld({ id: frist.id, titel }); }} />
        </div>
        <div className="fr-panel-gruppe">
          <div className="feld" style={{ flex: "1 1 150px" }}>
            <label htmlFor="p-datum">Frist</label>
            <input id="p-datum" type="date" className="eing" value={frist.datum} disabled={!darfSchreiben} onChange={(e) => { if (e.target.value) void beiFristFeld({ id: frist.id, datum: e.target.value }); }} />
          </div>
          {werFeld(frist.zustId, (v) => beiFristFeld({ id: frist.id, zustId: v }))}
          {erinnern(frist.erinnernTage, (t) => beiFristFeld({ id: frist.id, erinnernTage: t }))}
        </div>
        {darfSchreiben ? (
          <div style={{ display: "flex", gap: 8 }}>
            <Ladeknopf laedt={lauf === "erledigt"} disabled={lauf !== null} onClick={() => { setLauf("erledigt"); void beiFristFeld({ id: frist.id, erledigt: true }).finally(() => setLauf(null)).then(() => beiWeg()); }}>Als erledigt markieren</Ladeknopf>
            {sicher ? <Ladeknopf className="kn voll" laedt={lauf === "loeschen"} disabled={lauf !== null} ladetext="Löscht …" onClick={() => void loeschen(() => fristLoeschenAktion({ id: frist.id }), "Frist gelöscht.")}>Wirklich löschen</Ladeknopf> : <button type="button" className="kn" onClick={() => setSicher(true)}>Frist löschen</button>}
          </div>
        ) : null}
      </div>
    );
  }
  if (!antrag) return null;

  const f = fortschritt(antrag.unterlagen);
  const unterlagen = (neu: { t: string; ok: boolean }[]) => beiAntragFeld({ id: antrag.id, unterlagen: neu });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <div className="feld">
        <label htmlFor="p-programm">Programm</label>
        <input id="p-programm" className="eing" style={{ height: 36, fontWeight: 600, fontSize: 15 }} value={titel} disabled={!darfSchreiben} maxLength={160} onChange={(e) => setTitel(e.target.value)} onBlur={() => { if (titel.trim() && titel.trim() !== antrag.programm) void beiAntragFeld({ id: antrag.id, programm: titel }); }} />
        <span className="nb">{[antrag.stelle, ANTRAG_ART_NAME[antrag.art]].filter(Boolean).join(" · ")}</span>
      </div>

      <div className="fr-panel-gruppe">
        <div className="feld" style={{ flex: "1 1 150px" }}>
          <label htmlFor="p-status">Status</label>
          <select id="p-status" className="eing" value={antrag.status} disabled={!darfSchreiben} onChange={(e) => void beiStatus(e.target.value as AntragStatus)}>
            {[antrag.status, ...erlaubteUebergaenge(antrag.status)].map((s) => <option key={s} value={s}>{ANTRAG_STATUS_NAME[s]}</option>)}
          </select>
          <Status art={ANTRAG_STATUS_ART[antrag.status]}>{ANTRAG_STATUS_NAME[antrag.status]}</Status>
        </div>
        {werFeld(antrag.zustaendigId, (v) => beiAntragFeld({ id: antrag.id, zustaendigId: v }))}
        <div className="feld" style={{ flex: "1 1 150px" }}>
          <label htmlFor="p-art">Art</label>
          <select id="p-art" className="eing" value={antrag.art} disabled={!darfSchreiben} onChange={(e) => void beiAntragFeld({ id: antrag.id, art: e.target.value as AntragArt })}>
            {ANTRAG_ART.map((a) => <option key={a} value={a}>{ANTRAG_ART_NAME[a]}</option>)}
          </select>
        </div>
      </div>

      <div className="fr-panel-gruppe">
        <div className="feld" style={{ flex: "1 1 150px" }}>
          <label htmlFor="p-frist">Nächste Frist</label>
          <input id="p-frist" type="date" className="eing" value={antrag.fristDatum ?? ""} disabled={!darfSchreiben} onChange={(e) => void beiAntragFeld({ id: antrag.id, fristDatum: e.target.value || null })} />
        </div>
        {antrag.fristId ? (
          <div className="feld" style={{ flex: "2 1 200px" }}>
            <label htmlFor="p-was">Was ist fällig</label>
            <input id="p-was" className="eing" value={fristTitel} disabled={!darfSchreiben} maxLength={160} onChange={(e) => setFristTitel(e.target.value)} onBlur={() => { if (fristTitel.trim() && fristTitel !== antrag.fristTitel) void beiAntragFeld({ id: antrag.id, fristTitel }); }} />
          </div>
        ) : null}
        {antrag.fristId ? erinnern(antrag.erinnernTage, (t) => beiAntragFeld({ id: antrag.id, erinnernTage: t })) : null}
      </div>

      <div className="fr-panel-gruppe">
        <div className="feld" style={{ flex: "1 1 180px" }}>
          <label htmlFor="p-betrag">Betrag (beantragt)</label>
          <span className="fr-pruefen">Angaben prüfen</span>
          <input id="p-betrag" className="eing" value={betrag} disabled={!darfSchreiben} maxLength={120} onChange={(e) => setBetrag(e.target.value)} onBlur={() => { if (betrag !== antrag.betrag) void beiAntragFeld({ id: antrag.id, betrag }); }} />
        </div>
        <div className="feld" style={{ flex: "1 1 180px" }}>
          <label htmlFor="p-ergebnis">Ergebnis</label>
          <input id="p-ergebnis" className="eing" value={ergebnis} disabled={!darfSchreiben} maxLength={240} placeholder="noch offen" onChange={(e) => setErgebnis(e.target.value)} onBlur={() => { if (ergebnis !== antrag.ergebnis) void beiAntragFeld({ id: antrag.id, ergebnis }); }} />
        </div>
      </div>

      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h3 style={{ flex: 1, font: "600 11px var(--schrift-text), Inter, sans-serif", textTransform: "uppercase", letterSpacing: ".05em", color: "var(--mu)" }}>Benötigte Unterlagen</h3>
          <span className="nb">{f.gesamt === 0 ? "keine" : `${f.ok} von ${f.gesamt}`}</span>
        </div>
        <span className="fr-balken" aria-hidden="true" style={{ margin: "8px 0 4px" }}><span style={{ width: `${f.prozent}%` }} /></span>
        {antrag.unterlagen.map((u, i) => (
          <label key={`${i}-${u.t}`} className="fr-unterlage" data-ok={u.ok}>
            <input type="checkbox" checked={u.ok} disabled={!darfSchreiben} onChange={() => void unterlagen(antrag.unterlagen.map((x, j) => (j === i ? { ...x, ok: !x.ok } : x)))} />
            <span style={{ flex: 1 }}>{u.t}</span>
            {darfSchreiben ? <button type="button" className="kn" style={{ height: 24 }} aria-label={`${u.t} entfernen`} onClick={(e) => { e.preventDefault(); void unterlagen(antrag.unterlagen.filter((_, j) => j !== i)); }}>×</button> : null}
          </label>
        ))}
        {darfSchreiben && antrag.unterlagen.length < MAX_UNTERLAGEN ? (
          <form style={{ display: "flex", gap: 8, padding: "10px 0" }} onSubmit={(e) => { e.preventDefault(); const t = neueUnterlage.trim(); if (!t) return; setNeueUnterlage(""); void unterlagen([...antrag.unterlagen, { t, ok: false }]); }}>
            <label className="nur-screenreader" htmlFor="p-neu-unterlage">Neue Unterlage</label>
            <input id="p-neu-unterlage" className="eing" value={neueUnterlage} maxLength={120} onChange={(e) => setNeueUnterlage(e.target.value)} placeholder="Unterlage ergänzen, z. B. Firmenbuchauszug" />
            <button type="submit" className="kn">Hinzufügen</button>
          </form>
        ) : null}
      </div>

      <div className="feld">
        <label htmlFor="p-notizen">Notizen</label>
        <textarea id="p-notizen" className="eing" style={{ height: 96, padding: 8, resize: "vertical" }} value={notizen} disabled={!darfSchreiben} maxLength={5000}
          onChange={(e) => setNotizen(e.target.value)} onBlur={() => { if (notizen !== antrag.notizen) void beiAntragFeld({ id: antrag.id, notizen }); }} />
      </div>

      {darfWissen ? <p className="nb"><a href={`/wissen?q=${encodeURIComponent(antrag.programm)}`}>Wissen zu diesem Programm ansehen</a></p> : null}

      {darfSchreiben ? (
        <div>
          {sicher ? <Ladeknopf className="kn voll" laedt={lauf === "loeschen"} disabled={lauf !== null} ladetext="Löscht …" onClick={() => void loeschen(() => antragLoeschenAktion({ id: antrag.id }), "Antrag gelöscht.")}>Wirklich löschen</Ladeknopf> : <button type="button" className="kn" onClick={() => setSicher(true)}>Antrag löschen</button>}
        </div>
      ) : null}
    </div>
  );
}
