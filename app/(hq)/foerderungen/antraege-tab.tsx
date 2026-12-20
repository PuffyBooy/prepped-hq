import { useState } from "react";
import { Leerzustand } from "@/components/leerzustand";
import { Status } from "@/components/status";
import {
  ANTRAG_ART_NAME, ANTRAG_STATUS, ANTRAG_STATUS_ART, ANTRAG_STATUS_NAME, bisText, datumMitTag, erlaubteUebergaenge, fortschritt, type AntragStatus,
} from "@/lib/fristen-regeln";
import type { AntragZeile } from "@/lib/fristen-typen";

/** Anträge als Tabelle: Programm, Status, Verantwortlich, Unterlagen, Betrag, nächste Frist. Oben der Stand je Status als Filter. */
export function AntraegeTab({
  antraege, heute, darfSchreiben, beiOeffnen, beiStatus,
}: { antraege: AntragZeile[]; heute: string; darfSchreiben: boolean; beiOeffnen: (id: string) => void; beiStatus: (id: string, nach: AntragStatus) => void }) {
  const [stufe, setStufe] = useState<AntragStatus | null>(null);
  const sicht = stufe ? antraege.filter((a) => a.status === stufe) : antraege;
  return (
    <div className="fr-inhalt breit">
      <section className="flaeche fr-stand" aria-label="Stand">
        {ANTRAG_STATUS.map((s) => (
          <button key={s} type="button" aria-pressed={stufe === s} onClick={() => setStufe(stufe === s ? null : s)}>
            <Status art={ANTRAG_STATUS_ART[s]}>{ANTRAG_STATUS_NAME[s]}</Status>
            <strong>{antraege.filter((a) => a.status === s).length}</strong>
          </button>
        ))}
      </section>
      <section className="flaeche">
        {sicht.length === 0 ? (
          <Leerzustand satz={antraege.length === 0 ? "Noch kein Antrag eingetragen." : "Kein Antrag mit diesem Status."} aktion={stufe ? <button type="button" className="kn" onClick={() => setStufe(null)}>Alle zeigen</button> : undefined} />
        ) : (
          <div className="tabelle-huelle">
            <table className="tabelle" style={{ minWidth: 860 }}>
              <caption className="nur-screenreader">Anträge</caption>
              <thead>
                <tr>
                  <th scope="col">Programm</th><th scope="col">Status</th><th scope="col">Verantwortlich</th><th scope="col">Unterlagen</th><th scope="col">Betrag (beantragt)</th><th scope="col">Nächste Frist</th>
                </tr>
              </thead>
              <tbody>
                {sicht.map((a) => {
                  const f = fortschritt(a.unterlagen);
                  const frist = a.fristDatum && !a.fristErledigt ? a.fristDatum : null;
                  return (
                    <tr key={a.id}>
                      <td>
                        <button type="button" className="fr-link" onClick={() => beiOeffnen(a.id)}>{a.programm}</button>
                        <div className="nb">{[a.stelle, ANTRAG_ART_NAME[a.art]].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td>
                        {darfSchreiben ? (
                          <select className="eing" aria-label={`Status von ${a.programm}`} style={{ height: 28, width: "auto", padding: "0 6px" }} value={a.status} onChange={(e) => beiStatus(a.id, e.target.value as AntragStatus)}>
                            {[a.status, ...erlaubteUebergaenge(a.status)].map((s) => <option key={s} value={s}>{ANTRAG_STATUS_NAME[s]}</option>)}
                          </select>
                        ) : (
                          <Status art={ANTRAG_STATUS_ART[a.status]}>{ANTRAG_STATUS_NAME[a.status]}</Status>
                        )}
                      </td>
                      <td>{a.zustaendigName ?? "–"}</td>
                      <td>
                        <div className="nb">{f.gesamt === 0 ? "keine" : `${f.ok} von ${f.gesamt}`}</div>
                        <span className="fr-balken" aria-hidden="true"><span style={{ width: `${f.prozent}%` }} /></span>
                      </td>
                      <td>
                        <div>{a.betrag || "–"}</div>
                        <span className="fr-pruefen">Angaben prüfen</span>
                      </td>
                      <td>
                        {frist ? <><div>{datumMitTag(frist)} · {bisText(frist, heute)}</div><div className="nb">{a.fristTitel}</div></> : <span className="nb">{a.ergebnis || "–"}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
