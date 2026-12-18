"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { AufgabeDetail } from "@/lib/aufgaben-typen";
import { STATUS_NAME } from "@/lib/aufgaben-regeln";
import { datumZeit } from "@/lib/datum";
import { kommentarAktion } from "./aktionen";

/** Unteraufgaben (mit Haken) und Verlauf mit Kommentaren. Neue Einträge stehen unten; Kommentieren darf, wer schreiben darf. */
export function DetailVerlauf({
  d, beiUnter, beiGeaendert, beiUnterOeffnen,
}: {
  d: AufgabeDetail; beiUnter: (titel: string) => Promise<string | null>; beiGeaendert: () => void; beiUnterOeffnen: (id: string) => void;
}) {
  const [kommentar, setKommentar] = useState("");
  const [unter, setUnter] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);

  async function senden(e: React.FormEvent) {
    e.preventDefault();
    if (!kommentar.trim()) return;
    const a = await kommentarAktion({ id: d.id, text: kommentar });
    if (!a.ok) return setFehler(a.fehler);
    setKommentar("");
    setFehler(null);
    beiGeaendert();
  }

  async function unterAnlegen(e: React.FormEvent) {
    e.preventDefault();
    if (!unter.trim()) return;
    const f = await beiUnter(unter);
    if (f) return setFehler(f);
    setUnter("");
    setFehler(null);
  }

  return (
    <>
      {d.istUnteraufgabe ? null : (
        <section aria-labelledby="d-unter">
          <h3 className="zt" id="d-unter">Unteraufgaben {d.unter.filter((u) => u.status === "erledigt").length} von {d.unter.length}</h3>
          {d.unter.length === 0 ? <p className="nb">Keine Unteraufgaben.</p> : null}
          {d.unter.map((u) => (
            <button key={u.id} type="button" className="kn" style={{ width: "100%", justifyContent: "flex-start", marginTop: 4, textDecoration: u.status === "erledigt" ? "line-through" : "none" }} onClick={() => beiUnterOeffnen(u.id)}>
              PRE-{u.nummer} {u.titel} <span className="nb">· {STATUS_NAME[u.status]}</span>
            </button>
          ))}
          {d.darfAendern ? (
            <form onSubmit={unterAnlegen} style={{ display: "flex", gap: 6, marginTop: 6 }}>
              <label className="nur-screenreader" htmlFor="d-unter-neu">Neue Unteraufgabe</label>
              <input id="d-unter-neu" className="eing" style={{ height: 30 }} placeholder="Unteraufgabe hinzufügen …" value={unter} onChange={(e) => setUnter(e.target.value)} maxLength={200} />
              <button type="submit" className="kn" style={{ height: 30 }}>Hinzufügen</button>
            </form>
          ) : null}
        </section>
      )}

      <section aria-labelledby="d-verlauf">
        <h3 className="zt" id="d-verlauf">Verlauf · {d.verlauf.filter((v) => !v.system).length} Kommentare</h3>
        {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {d.verlauf.map((v) => (
            <li key={v.id} className="zeile" style={{ alignItems: "flex-start", padding: "6px 0" }}>
              <Avatar name={v.autorName ?? "?"} farbe={v.autorFarbe ?? "#e9e9e1"} groesse={22} />
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", color: v.system ? "var(--mu)" : "var(--tx)" }}>
                {v.system ? `${(v.autorName ?? "Jemand").split(" ")[0]} ${v.text}` : <><strong>{v.autorName ?? "Jemand"}</strong><br />{v.text}</>}
                <br /><span className="nb">{datumZeit(v.am)}</span>
              </span>
            </li>
          ))}
        </ul>
        {d.darfSchreiben ? (
          <form onSubmit={senden} style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <label className="nur-screenreader" htmlFor="d-komm">Kommentar schreiben</label>
            <input id="d-komm" className="eing" style={{ height: 32 }} placeholder="Kommentar schreiben …" value={kommentar} onChange={(e) => setKommentar(e.target.value)} maxLength={2000} />
            <button type="submit" className="kn voll">Senden</button>
          </form>
        ) : null}
      </section>
    </>
  );
}
