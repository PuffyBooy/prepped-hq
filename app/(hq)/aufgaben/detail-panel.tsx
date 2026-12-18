"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Ladezustand } from "@/components/leerzustand";
import { preNummer, type Status } from "@/lib/aufgaben-regeln";
import type { AufgabeDetail, PersonAuswahl, ProjektZeile } from "@/lib/aufgaben-typen";
import { aendernAktion, anlegenAktion, detailLadenAktion, gesehenAktion, loeschenAktion } from "./aktionen";
import { DetailFelder, type FeldAenderung } from "./detail-felder";
import { DetailVerlauf } from "./detail-verlauf";

/**
 * Inhalt des Seitenpanels „Aufgabe“: Titel, Felder, Beschreibung, Herkunft (Link zurück zur Chat-Nachricht, nur wenn man
 * den Kanal sehen darf), Unteraufgaben, Verlauf. Beim Öffnen gilt die Aufgabe als gesehen („Neu für dich“ verschwindet).
 * Änderungen kommen auch von anderen über die Echtzeit-Verbindung (Ereignis „aufgabe“ mit der ID).
 */
export function DetailPanel({
  id, personen, projekte, beiGeaendert, beiStatus, beiGeloescht, beiOeffnen,
}: {
  id: string; personen: PersonAuswahl[]; projekte: ProjektZeile[]; beiGeaendert: () => void;
  beiStatus: (id: string, nach: Status) => Promise<void>; beiGeloescht: () => void; beiOeffnen: (id: string) => void;
}) {
  const { hoeren, verbunden } = useEchtzeit();
  const [d, setD] = useState<AufgabeDetail | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [titel, setTitel] = useState("");
  const [beschreibung, setBeschreibung] = useState("");
  const [sicher, setSicher] = useState(false);

  const laden = useCallback(async () => {
    const a = await detailLadenAktion({ id });
    if (!a.ok) return setFehler(a.fehler);
    setFehler(null);
    setD(a.detail);
    setTitel(a.detail.titel);
    setBeschreibung(a.detail.beschreibung);
    if (a.detail.neu) void gesehenAktion({ id }).then(beiGeaendert);
  }, [id, beiGeaendert]);
  const aktuell = useRef(laden);
  useEffect(() => {
    aktuell.current = laden;
  });
  useEffect(() => {
    void aktuell.current();
  }, [id, verbunden]);
  useEffect(() => hoeren("aufgabe", (x) => {
    if ((x as { id?: string } | null)?.id === id) void aktuell.current();
  }), [hoeren, id]);

  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>) {
    const a = await f();
    if (!a.ok) setFehler(a.fehler ?? "Das hat nicht geklappt.");
    else setFehler(null);
    await laden();
    beiGeaendert();
  }

  const feld = (f: FeldAenderung) => los(() => aendernAktion({ id, ...f }));

  if (!d) return fehler ? <div role="alert" className="fehler">{fehler}</div> : <Ladezustand />;
  const h = d.herkunft;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <div>
        <span className="nb">{preNummer(d.nummer)}{d.istUnteraufgabe ? " · Unteraufgabe" : ""}</span>
        <label className="nur-screenreader" htmlFor="d-titel">Titel</label>
        <input id="d-titel" className="eing" style={{ height: 36, fontWeight: 600, fontSize: 15 }} value={titel} disabled={!d.darfAendern} maxLength={200}
          onChange={(e) => setTitel(e.target.value)} onBlur={() => { if (titel.trim() && titel.trim() !== d.titel) void feld({ titel } as never); else setTitel(d.titel); }} />
      </div>

      <DetailFelder d={d} personen={personen} projekte={projekte} beiStatus={(s) => void los(async () => { await beiStatus(d.id, s); return { ok: true }; })} beiFeld={(f) => void feld(f)} />

      {h ? (
        <p className="nb" style={{ margin: 0 }}>
          Herkunft: Nachricht in {h.kanalName ?? "einem Kanal, den du nicht sehen darfst"}
          {h.darfOeffnen ? <> · <Link href={`/chat?kanal=${h.kanalId}${h.elternId ? `&thread=${h.elternId}` : `&nachricht=${h.nachrichtId}`}`}>zur Nachricht</Link></> : null}
        </p>
      ) : null}

      <div className="feld">
        <label htmlFor="d-besch">Beschreibung</label>
        <textarea id="d-besch" className="eing" style={{ height: 90, padding: 8 }} value={beschreibung} disabled={!d.darfAendern} maxLength={5000}
          onChange={(e) => setBeschreibung(e.target.value)} onBlur={() => { if (beschreibung !== d.beschreibung) void feld({ beschreibung } as never); }} />
      </div>

      <DetailVerlauf
        d={d}
        beiGeaendert={() => { void laden(); beiGeaendert(); }}
        beiUnterOeffnen={beiOeffnen}
        beiUnter={async (t) => {
          const a = await anlegenAktion({ titel: t, elternId: d.id });
          if (!a.ok) return a.fehler;
          await laden();
          beiGeaendert();
          return null;
        }}
      />

      {d.darfAendern ? (
        <div>
          {sicher ? (
            <button type="button" className="kn voll" onClick={() => void loeschenAktion({ id }).then((a) => { if (a.ok) beiGeloescht(); else setFehler(a.fehler); })}>Wirklich löschen</button>
          ) : (
            <button type="button" className="kn" onClick={() => setSicher(true)}>Aufgabe löschen</button>
          )}
        </div>
      ) : null}
    </div>
  );
}
