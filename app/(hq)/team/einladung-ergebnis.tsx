"use client";

import { useId, useState } from "react";
import type { EinladungErgebnis } from "./aktionen";

/**
 * Nach dem Einladen: Ist Brevo nicht verbunden, wurde keine Mail verschickt, und der Link wird zum Kopieren
 * gezeigt (docs/ARCHITEKTUR.md: ruhiger Hinweis statt Fehler). Den Link gibt es nur jetzt: in der Datenbank
 * liegt nur sein Hash.
 */
export function EinladungErgebnisAnsicht({ ergebnis }: { ergebnis: EinladungErgebnis }) {
  const id = useId();
  const [kopiert, setKopiert] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  async function kopieren() {
    try {
      await navigator.clipboard.writeText(ergebnis.link);
      setKopiert(true);
      setFehler(null);
    } catch {
      setFehler("Kopieren hat nicht geklappt. Markiere den Link und kopiere ihn von Hand.");
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ margin: 0 }} role="status">
        {ergebnis.mailGesendet
          ? `Die Einladung ist per Mail an ${ergebnis.mail} unterwegs. Den Link kannst du auch selbst weitergeben. Er gilt ${ergebnis.gueltigTage} Tage und nur einmal.`
          : `Brevo ist noch nicht verbunden, darum wurde keine Mail verschickt. Schicke ${ergebnis.mail} diesen Link selbst. Er gilt ${ergebnis.gueltigTage} Tage und nur einmal.`}
      </p>
      {ergebnis.adresse ? <p className="nb" style={{ margin: 0 }}>Die Adresse {ergebnis.adresse} wird angelegt, sobald die Person ihr Konto erstellt hat.</p> : null}
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <>
          <label className="nur-screenreader" htmlFor={`${id}-link`}>
            Einladungslink
          </label>
          <input id={`${id}-link`} className="eing" readOnly value={ergebnis.link} onFocus={(e) => e.currentTarget.select()} />
          <div>
            <button type="button" className="kn" onClick={kopieren}>
              {kopiert ? "Kopiert" : "Link kopieren"}
            </button>
          </div>
      </>
    </div>
  );
}
