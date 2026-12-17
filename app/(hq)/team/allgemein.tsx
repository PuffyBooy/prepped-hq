"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { allgemeinSpeichernAktion, zfaPflichtAktion } from "./aktionen-rechte";
import type { TeamDaten } from "./daten";

/** Allgemein: Firmenname, Zeitzone, Arbeitszeit (keine Push außerhalb), 2FA-Pflicht ein/aus (nur Owner) */
export function Allgemein({ daten, darfAendern }: { daten: TeamDaten; darfAendern: boolean }) {
  const router = useRouter();
  const id = useId();
  const a = daten.allgemein;
  const [firmenname, setFirmenname] = useState(a.firmenname);
  const [zeitzone, setZeitzone] = useState(a.zeitzone);
  const [von, setVon] = useState(a.arbeitszeitVon);
  const [bis, setBis] = useState(a.arbeitszeitBis);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gespeichert, setGespeichert] = useState(false);

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setGespeichert(false);
    const r = await allgemeinSpeichernAktion({ firmenname, zeitzone, arbeitszeitVon: von, arbeitszeitBis: bis });
    if (!r.ok) {
      setFehler(r.fehler);
      return;
    }
    setGespeichert(true);
    router.refresh();
  }

  async function pflichtUm() {
    setFehler(null);
    const r = await zfaPflichtAktion({ an: !a.zfaPflicht });
    if (!r.ok) setFehler(r.fehler);
    router.refresh();
  }

  return (
    <section className="flaeche" aria-labelledby={`${id}-t`}>
      <div className="abschnitt-kopf">
        <h2 id={`${id}-t`}>Allgemein</h2>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>
          {fehler}
        </div>
      ) : null}
      <div className="zeile">
        <span style={{ flex: "1 1 260px" }}>
          <strong style={{ fontWeight: 600 }}>2FA Pflicht für alle</strong>
          <span className="nb" style={{ display: "block" }}>
            Wer noch keine 2FA oder keinen Passkey hat, muss sie beim nächsten Besuch einrichten. Nur der Owner kann das ändern.
          </span>
        </span>
        <button type="button" role="switch" aria-checked={a.zfaPflicht} className="kn" disabled={!daten.istOwner} onClick={pflichtUm}>
          {a.zfaPflicht ? "An" : "Aus"}
        </button>
      </div>
      <form onSubmit={speichern} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", padding: 14 }}>
        <div className="feld" style={{ flex: "1 1 200px" }}>
          <label htmlFor={`${id}-fn`}>Firmenname</label>
          <input id={`${id}-fn`} className="eing" value={firmenname} onChange={(e) => setFirmenname(e.target.value)} disabled={!darfAendern} />
        </div>
        <div className="feld" style={{ flex: "1 1 180px" }}>
          <label htmlFor={`${id}-zz`}>Zeitzone</label>
          <input id={`${id}-zz`} className="eing" value={zeitzone} onChange={(e) => setZeitzone(e.target.value)} disabled={!darfAendern} />
        </div>
        <div className="feld">
          <label htmlFor={`${id}-von`}>Arbeitszeit von</label>
          <input id={`${id}-von`} className="eing" type="time" value={von} onChange={(e) => setVon(e.target.value)} disabled={!darfAendern} style={{ width: 120 }} />
        </div>
        <div className="feld">
          <label htmlFor={`${id}-bis`}>bis</label>
          <input id={`${id}-bis`} className="eing" type="time" value={bis} onChange={(e) => setBis(e.target.value)} disabled={!darfAendern} style={{ width: 120 }} />
        </div>
        {darfAendern ? (
          <button type="submit" className="kn">
            Speichern
          </button>
        ) : null}
        {gespeichert ? <span role="status" className="nb">Gespeichert.</span> : null}
      </form>
      <p className="nb" style={{ margin: 0, padding: "0 14px 14px" }}>
        Sprache: Deutsch (Österreich). Außerhalb der Arbeitszeit gibt es später keine Push-Mitteilungen.
      </p>
    </section>
  );
}
