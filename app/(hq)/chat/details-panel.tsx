"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Ladeknopf } from "@/components/ladeknopf";
import { Ladezustand } from "@/components/leerzustand";
import { groesseText, type Meldungen } from "@/lib/chat-regeln";
import type { KanalDetails, KanalZeile } from "@/lib/chat-typen";
import { datumKurz } from "@/lib/datum";
import { archivAktion, detailsLadenAktion, meldungenAktion, verlassenAktion } from "./aktionen";
import { MitgliederListe } from "./mitglieder-liste";

const MELDUNGEN: { wert: Meldungen; text: string }[] = [
  { wert: "alle", text: "Alle Nachrichten" },
  { wert: "erwaehnungen", text: "Nur Erwähnungen" },
  { wert: "stumm", text: "Stumm" },
];

/**
 * Inhalt des Seitenpanels „Details“: Benachrichtigungen für diesen Kanal, Angeheftet, Dateien, Mitglieder,
 * Verlassen, Archivieren. Der Server prüft jede Aktion nochmal.
 */
export function DetailsPanel({
  kanal, ich, beiGeaendert, beiOeffnen,
}: {
  kanal: KanalZeile; ich: string; beiGeaendert: () => void; beiOeffnen: (nachrichtId: string) => void;
}) {
  const { hoeren, verbunden } = useEchtzeit();
  const [d, setD] = useState<KanalDetails | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const a = await detailsLadenAktion({ kanalId: kanal.id });
    if (a.ok) {
      setD(a.details);
      setFehler(null);
    } else setFehler(a.fehler);
  }, [kanal.id]);
  const aktuell = useRef(laden);
  useEffect(() => {
    aktuell.current = laden;
  });
  useEffect(() => {
    void aktuell.current();
  }, [kanal.id, verbunden]);
  useEffect(() => hoeren("chat", (x) => {
    if ((x as { id?: string } | null)?.id === kanal.id) void aktuell.current();
  }), [hoeren, kanal.id]);

  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>) {
    setFehler(null);
    const a = await f();
    if (!a.ok) return setFehler(a.fehler ?? "Das hat nicht geklappt.");
    await laden();
    beiGeaendert();
  }

  async function mitLadezustand(name: string, f: () => Promise<void>) {
    setLaeuft(name);
    try {
      await f();
    } finally {
      setLaeuft(null);
    }
  }

  if (!d) return fehler ? <div role="alert" className="fehler">{fehler}</div> : <Ladezustand />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {kanal.beschreibung ? <p className="nb" style={{ margin: 0 }}>{kanal.beschreibung}</p> : null}

      <section aria-labelledby="det-meld">
        <h3 className="zt" id="det-meld">Benachrichtigungen</h3>
        <label htmlFor="det-meld-wahl" className="nur-screenreader">Benachrichtigungen für diesen Kanal</label>
        <select id="det-meld-wahl" className="eing" value={kanal.meldungen} onChange={(e) => void los(() => meldungenAktion({ kanalId: kanal.id, meldungen: e.target.value }))}>
          {MELDUNGEN.map((m) => <option key={m.wert} value={m.wert}>{m.text}</option>)}
        </select>
      </section>

      <section aria-labelledby="det-pin">
        <h3 className="zt" id="det-pin">Angeheftet ({d.angeheftet.length})</h3>
        {d.angeheftet.length === 0 ? <p className="nb">Noch nichts angeheftet. „…“ an einer Nachricht, dann Anheften.</p> : null}
        {d.angeheftet.map((n) => (
          <button key={n.id} type="button" className="kn" style={{ height: "auto", minHeight: 32, width: "100%", justifyContent: "flex-start", whiteSpace: "normal", textAlign: "left", padding: "6px 10px", marginTop: 4 }} onClick={() => beiOeffnen(n.id)}>
            <span><strong>{n.autorName}:</strong> {n.text.length > 90 ? `${n.text.slice(0, 89)}…` : n.text}</span>
          </button>
        ))}
      </section>

      <section aria-labelledby="det-dat">
        <h3 className="zt" id="det-dat">Dateien ({d.dateien.length})</h3>
        {d.dateien.length === 0 ? <p className="nb">Noch keine Dateien in diesem Kanal.</p> : null}
        {d.dateien.map((f) => (
          <div key={f.id} className="zeile" style={{ padding: "6px 0" }}>
            <a href={`/api/dateien/${f.id}`} download={f.name} style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{f.name}</a>
            <span className="nb">{groesseText(f.groesse)} · {f.von} · {datumKurz(f.am)}</span>
          </div>
        ))}
      </section>

      <MitgliederListe kanalId={kanal.id} details={d} ich={ich} verwalten={kanal.verwalten} los={los} />

      {kanal.art === "dm" ? null : (
        <section style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Ladeknopf laedt={laeuft === "verlassen"} disabled={laeuft !== null} onClick={() => void mitLadezustand("verlassen", () => los(() => verlassenAktion({ kanalId: kanal.id })))}>Kanal verlassen</Ladeknopf>
          {kanal.verwalten ? (
            <Ladeknopf laedt={laeuft === "archiv"} disabled={laeuft !== null} onClick={() => void mitLadezustand("archiv", () => los(() => archivAktion({ kanalId: kanal.id, archiviert: !kanal.archiviert })))}>
              {kanal.archiviert ? "Wiederherstellen" : "Archivieren"}
            </Ladeknopf>
          ) : null}
        </section>
      )}
    </div>
  );
}
