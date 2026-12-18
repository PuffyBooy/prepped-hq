"use client";

import { PRIO, PRIO_NAME, STATUS, STATUS_NAME, type Prio, type Status } from "@/lib/aufgaben-regeln";
import type { AufgabeDetail, PersonAuswahl, ProjektZeile } from "@/lib/aufgaben-typen";

export type FeldAenderung = { zustaendigId?: string | null; projektId?: string | null; prio?: Prio; frist?: string | null };

/**
 * Die Felder einer Aufgabe im Panel: Status, Zuständig, Priorität, Fällig, Projekt. Wer nicht bearbeiten darf, sieht
 * die Auswahl gesperrt (Status ändern darf auch ein Externer, dem die Aufgabe gehört: `darfSchreiben`).
 */
export function DetailFelder({
  d, personen, projekte, beiStatus, beiFeld,
}: {
  d: AufgabeDetail; personen: PersonAuswahl[]; projekte: ProjektZeile[];
  beiStatus: (s: Status) => void; beiFeld: (f: FeldAenderung) => void;
}) {
  const zeile = (id: string, label: string, kind: React.ReactNode) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <label className="nb" htmlFor={id} style={{ width: 78 }}>{label}</label>
      {kind}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {zeile("f-status", "Status", (
        <select id="f-status" className="eing" style={{ height: 30 }} value={d.status} disabled={!d.darfSchreiben} onChange={(e) => beiStatus(e.target.value as Status)}>
          {STATUS.map((s) => <option key={s} value={s}>{STATUS_NAME[s]}</option>)}
        </select>
      ))}
      {zeile("f-zust", "Zuständig", (
        <select id="f-zust" className="eing" style={{ height: 30 }} value={d.zustaendigId ?? ""} disabled={!d.darfAendern} onChange={(e) => beiFeld({ zustaendigId: e.target.value || null })}>
          <option value="">niemand</option>
          {d.zustaendigId && !personen.some((p) => p.id === d.zustaendigId) ? <option value={d.zustaendigId}>{d.zustaendigName}</option> : null}
          {personen.map((p) => <option key={p.id} value={p.id}>{p.name}{p.extern ? " (extern)" : ""}</option>)}
        </select>
      ))}
      {zeile("f-prio", "Priorität", (
        <select id="f-prio" className="eing" style={{ height: 30 }} value={d.prio} disabled={!d.darfAendern} onChange={(e) => beiFeld({ prio: e.target.value as Prio })}>
          {PRIO.map((p) => <option key={p} value={p}>{PRIO_NAME[p]}</option>)}
        </select>
      ))}
      {zeile("f-frist", "Fällig", (
        <span style={{ display: "flex", gap: 6, flex: 1 }}>
          <input id="f-frist" type="date" className="eing" style={{ height: 30 }} value={d.frist ?? ""} disabled={!d.darfAendern} onChange={(e) => beiFeld({ frist: e.target.value || null })} />
          {d.frist && d.darfAendern ? <button type="button" className="kn" style={{ height: 30 }} onClick={() => beiFeld({ frist: null })} aria-label="Frist entfernen">×</button> : null}
        </span>
      ))}
      {d.istUnteraufgabe ? null : zeile("f-proj", "Projekt", (
        <select id="f-proj" className="eing" style={{ height: 30 }} value={d.projektId ?? ""} disabled={!d.darfAendern} onChange={(e) => beiFeld({ projektId: e.target.value || null })}>
          <option value="">ohne Projekt</option>
          {projekte.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      ))}
    </div>
  );
}
