"use client";

import Link from "next/link";
import { useCallback, useId, useState } from "react";
import { Seitenpanel } from "@/components/dialog";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { alleGelesenAktion, einzelnGelesenAktion, glockeLaden, type GlockeStand } from "@/app/(hq)/glocke-aktionen";
import { datumZeit } from "@/lib/datum";

/**
 * Glocke mit Zahl im Menü, Liste der Benachrichtigungen im Seitenpanel, „Alle als gelesen“ (docs/SEITEN.md).
 * Die Zahl erscheint nur, wenn man etwas tun muss (ungelesen > 0). Neue Benachrichtigungen kommen ohne Neuladen
 * über die Echtzeit-Verbindung; nach jeder (Neu-)Verbindung wird der Stand frisch geholt.
 */
export function Glocke({ klein }: { klein: boolean }) {
  const id = useId();
  const [stand, setStand] = useState<GlockeStand>({ ungelesen: 0, liste: [] });
  const [offen, setOffen] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [geladen, setGeladen] = useState(false);

  const laden = useCallback(async () => {
    const a = await glockeLaden();
    if (a.ok) {
      setStand({ ungelesen: a.ungelesen, liste: a.liste });
      setFehler(false);
    } else {
      setFehler(true);
    }
    setGeladen(true);
  }, []);
  useEchtzeitLaden("benachrichtigung", laden);

  async function alleGelesen() {
    await alleGelesenAktion();
    await laden();
  }

  async function gelesen(benId: string) {
    await einzelnGelesenAktion({ id: benId });
    await laden();
  }

  return (
    <>
      <button type="button" className="menue-knopf" onClick={() => setOffen(true)} aria-haspopup="dialog" aria-label={klein ? (stand.ungelesen > 0 ? `Benachrichtigungen, ${stand.ungelesen} ungelesen` : "Benachrichtigungen") : undefined}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {klein ? null : <span style={{ flex: 1 }}>Benachrichtigungen</span>}
        {stand.ungelesen > 0 ? <><span className="abzeichen" data-testid="glocke-zahl">{stand.ungelesen}</span><span className="nur-screenreader"> ungelesen</span></> : null}
      </button>
      <Seitenpanel offen={offen} beiSchliessen={() => setOffen(false)} titel="Benachrichtigungen">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }} aria-labelledby={id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span className="nb" id={id}>
              {stand.ungelesen > 0 ? `${stand.ungelesen} ungelesen` : "Alles gelesen"}
            </span>
            <button type="button" className="kn" onClick={alleGelesen} disabled={stand.ungelesen === 0}>
              Alle als gelesen
            </button>
          </div>
          {fehler ? (
            <div role="alert" className="meldung fehler-meldung">
              Die Benachrichtigungen konnten nicht geladen werden.
            </div>
          ) : null}
          {geladen && stand.liste.length === 0 && !fehler ? <p className="nb" style={{ margin: 0 }}>Noch keine Benachrichtigungen.</p> : null}
          {!geladen ? <p className="nb" style={{ margin: 0 }}>Lädt …</p> : null}
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {stand.liste.map((b) => (
              <li key={b.id} className="glocke-zeile" data-gelesen={b.gelesen}>
                <span className="glocke-punkt" aria-hidden="true" />
                <span style={{ flex: 1, minWidth: 0 }}>
                  {b.link ? (
                    <Link href={b.link} onClick={() => { void gelesen(b.id); setOffen(false); }}>
                      {b.text}
                    </Link>
                  ) : (
                    <span>{b.text}</span>
                  )}
                  <span className="nb" style={{ display: "block" }}>
                    {datumZeit(b.erstelltAm)}
                    {b.gelesen ? "" : " · neu"}
                  </span>
                </span>
                {!b.gelesen && !b.link ? (
                  <button type="button" className="kn" onClick={() => gelesen(b.id)} aria-label={`„${b.text}“ als gelesen markieren`}>
                    Gelesen
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </Seitenpanel>
    </>
  );
}
