"use client";

import Link from "next/link";
import { useState } from "react";
import { hinweisMerkenAktion } from "@/app/(hq)/hinweis-aktionen";
import type { Schritt } from "@/lib/hinweise-regeln";

/**
 * „Erste Schritte“ auf Heute (Muster aus Prepped): eine kleine Checkliste mit Balken. Nur der nächste offene Schritt hat
 * einen Knopf. Sind alle erledigt oder wurde „Ausblenden“ geklickt, verschwindet die Karte für immer.
 */
export function ErsteSchritte({ schritte }: { schritte: Schritt[] }) {
  const [weg, setWeg] = useState(false);
  const fertig = schritte.filter((s) => s.erledigt).length;
  if (weg || schritte.length === 0) return null;
  const naechster = schritte.find((s) => !s.erledigt);
  function ausblenden() {
    setWeg(true);
    void hinweisMerkenAktion({ id: "erste-schritte" });
  }
  return (
    <section className="flaeche erste-schritte" aria-labelledby="erste-t">
      <h2 id="erste-t">Erste Schritte im HQ</h2>
      <div className="erste-balken" role="progressbar" aria-valuemin={0} aria-valuemax={schritte.length} aria-valuenow={fertig} aria-label="Fortschritt">
        <span style={{ width: `${(fertig / schritte.length) * 100}%` }} />
      </div>
      <p className="nb" style={{ margin: "0 0 4px" }}>
        {naechster ? `${fertig} von ${schritte.length} erledigt.` : "Alles erledigt. Danke, du bist startklar."}
      </p>
      {schritte.map((s) => (
        <div key={s.id} className="erste-zeile" data-erledigt={s.erledigt}>
          <span aria-hidden="true" style={{ width: 16, textAlign: "center", fontWeight: 600 }}>{s.erledigt ? "✓" : "○"}</span>
          <span className="titel" style={{ flex: 1, fontWeight: s === naechster ? 600 : 400 }}>
            {s.titel}
            {s.erledigt ? <span className="nur-screenreader"> (erledigt)</span> : null}
          </span>
          {s === naechster ? (
            <Link href={s.link} className="kn voll">
              Los
            </Link>
          ) : null}
        </div>
      ))}
      <div style={{ marginTop: 8 }}>
        <button type="button" className="kn" onClick={ausblenden}>
          {naechster ? "Ausblenden" : "Fertig, ausblenden"}
        </button>
      </div>
    </section>
  );
}
