"use client";

import { useState } from "react";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { preNummer } from "@/lib/aufgaben-regeln";

/**
 * „Neu für dich“ (Entwurf C): Aufgaben, die dir jemand anderes zugewiesen oder geändert hat, seit du sie angesehen hast.
 * Eine Zeile mit „wer hat was getan“, Klick öffnet die Aufgabe, „Alle als gelesen“ leert den Block.
 */
const ZEIGEN = 5;

export function NeuFuerDich({ aufgaben, beiOeffnen, beiAlleGelesen }: { aufgaben: AufgabeKarte[]; beiOeffnen: (id: string) => void; beiAlleGelesen: () => void }) {
  // Bei vielen neuen Aufgaben zeigt der Block nur die ersten 5, damit das Board nicht weit nach unten rutscht
  const [alle, setAlle] = useState(false);
  if (aufgaben.length === 0) return null;
  const sichtbar = alle ? aufgaben : aufgaben.slice(0, ZEIGEN);
  return (
    <section className="neu-fuer-dich" aria-labelledby="neu-titel">
      <div className="abschnitt-kopf">
        <h2 id="neu-titel">Neu für dich ({aufgaben.length})</h2>
        <button type="button" className="kn" style={{ height: 26 }} onClick={beiAlleGelesen}>Alle als gelesen</button>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {sichtbar.map((a) => (
          <li key={a.id} className="zeile">
            <button type="button" style={{ flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "transparent", padding: 0, cursor: "pointer", font: "inherit", color: "var(--tx)" }} onClick={() => beiOeffnen(a.id)}>
              <strong>{preNummer(a.nummer)}</strong> {a.titel}
              <br /><span className="nb">{(a.geaendertVonName ?? "Jemand").split(" ")[0]} {a.letzteAenderung}</span>
            </button>
          </li>
        ))}
      </ul>
      {aufgaben.length > ZEIGEN ? (
        <div style={{ padding: "8px 14px" }}>
          <button type="button" className="kn" style={{ height: 26 }} aria-expanded={alle} onClick={() => setAlle(!alle)}>
            {alle ? "Weniger anzeigen" : `Alle ${aufgaben.length} anzeigen`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
