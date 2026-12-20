"use client";

import { useState } from "react";
import { zustimmenAktion } from "./aktionen";

type Felder = { client_id: string; redirect_uri: string; response_type: string; code_challenge: string; code_challenge_method: string; resource?: string; state?: string };

/** Die zwei Knöpfe der Zustimmungsseite. Danach geht der Browser zur Adresse der KI zurück (auch App-Adressen wie cursor://). */
export function Zustimmung({ felder, erlaubt }: { felder: Felder; erlaubt: boolean }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [fertig, setFertig] = useState(false);

  async function senden(entscheidung: "erlauben" | "abbrechen") {
    setLaeuft(true);
    setFehler(null);
    const r = await zustimmenAktion({ ...felder, entscheidung });
    if (!r.ok) {
      setLaeuft(false);
      setFehler(r.fehler);
      return;
    }
    setFertig(true);
    window.location.assign(r.weiter);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {fertig ? <div role="status" className="meldung">Du wirst zurück zu deiner KI geleitet. Du kannst dieses Fenster danach schließen.</div> : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="kn voll gross" disabled={laeuft || fertig || !erlaubt} onClick={() => void senden("erlauben")}>Erlauben</button>
        <button type="button" className="kn gross" disabled={laeuft || fertig} onClick={() => void senden("abbrechen")}>Abbrechen</button>
      </div>
    </div>
  );
}
