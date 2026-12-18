"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/dialog";
import type { KanalImBrowser } from "@/lib/chat-typen";
import { alleKanaeleAktion, beitretenAktion, direktnachrichtAktion, personenLadenAktion } from "./aktionen";

/** „Alle Kanäle“: öffentliche Kanäle zum Beitreten, dazu meine privaten. Externe sehen nur ihre eigenen. */
export function AlleKanaeleDialog({ offen, beiSchliessen, beiOeffnen }: { offen: boolean; beiSchliessen: () => void; beiOeffnen: (id: string) => void }) {
  const [liste, setListe] = useState<KanalImBrowser[] | null>(null);
  const [q, setQ] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!offen) return;
    void alleKanaeleAktion().then((a) => (a.ok ? setListe(a.kanaele) : setFehler(a.fehler)));
  }, [offen]);

  async function beitreten(k: KanalImBrowser) {
    const a = await beitretenAktion({ kanalId: k.id });
    if (!a.ok) return setFehler(a.fehler);
    beiSchliessen();
    beiOeffnen(k.id);
  }

  const gefiltert = (liste ?? []).filter((k) => `${k.name} ${k.beschreibung}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog offen={offen} beiSchliessen={beiSchliessen} titel={`Alle Kanäle${liste ? ` (${liste.length})` : ""}`}>
      <div className="feld" style={{ marginBottom: 10 }}>
        <label htmlFor="alle-q">Kanal suchen</label>
        <input id="alle-q" className="eing" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name oder Thema" data-autofokus />
      </div>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {liste === null ? null : gefiltert.length === 0 ? <p className="nb" role="status">Kein Kanal mit diesem Namen.</p> : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {gefiltert.map((k) => (
            <li key={k.id} className="zeile">
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>#{k.name}</strong>{k.archiviert ? " (archiviert)" : ""}<br />
                <span className="nb">{k.beschreibung || "Keine Beschreibung"} · {k.mitglieder} {k.mitglieder === 1 ? "Mitglied" : "Mitglieder"}</span>
              </span>
              {k.dabei ? (
                <button type="button" className="kn" onClick={() => { beiSchliessen(); beiOeffnen(k.id); }}>Öffnen</button>
              ) : (
                <button type="button" className="kn voll" onClick={() => void beitreten(k)}>Beitreten</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/** Neue Direktnachricht: eine oder mehrere Personen wählen (mehrere ergeben eine Gruppe). Keine Externen. */
export function DirektDialog({ offen, beiSchliessen, beiOeffnen }: { offen: boolean; beiSchliessen: () => void; beiOeffnen: (id: string) => void }) {
  const [personen, setPersonen] = useState<{ id: string; name: string; rolle: string }[] | null>(null);
  const [gewaehlt, setGewaehlt] = useState<string[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!offen) return;
    void personenLadenAktion().then((a) => (a.ok ? setPersonen(a.personen) : setFehler(a.fehler)));
  }, [offen]);

  async function los() {
    const a = await direktnachrichtAktion({ kontoIds: gewaehlt });
    if (!a.ok) return setFehler(a.fehler);
    setGewaehlt([]);
    beiSchliessen();
    beiOeffnen(a.id);
  }

  return (
    <Dialog offen={offen} beiSchliessen={beiSchliessen} titel="Neue Direktnachricht" fuss={<>
      <button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button>
      <button type="button" className="kn voll" disabled={gewaehlt.length === 0} onClick={() => void los()}>Unterhaltung öffnen</button>
    </>}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {personen === null ? null : personen.length === 0 ? <p className="nb">Es gibt niemanden, dem du direkt schreiben kannst.</p> : (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="zt">Mit wem? Mehrere ergeben eine Gruppe.</legend>
          {personen.map((p) => (
            <label key={p.id} className="zeile" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={gewaehlt.includes(p.id)} onChange={(e) => setGewaehlt(e.target.checked ? [...gewaehlt, p.id] : gewaehlt.filter((x) => x !== p.id))} />
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className="nb">{p.rolle}</span>
            </label>
          ))}
        </fieldset>
      )}
    </Dialog>
  );
}
