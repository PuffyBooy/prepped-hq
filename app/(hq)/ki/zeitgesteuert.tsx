"use client";

import { useCallback, useEffect, useState } from "react";
import type { AutomationZeile } from "@/lib/automationen/lesen";
import { zeitLesenAktion, zeitSetzenAktion } from "./automationen-aktionen";

/**
 * Karte „Zeitgesteuert“ im Tab „Automatik“ von „KI verbinden“: ein Schalter je Automation, nur für die eigene Person.
 * Lädt ihre Daten selbst (Server-Action), damit die Seite drumherum unverändert bleibt. Standard: alles aus.
 */
export function Zeitgesteuert() {
  const [zeilen, setZeilen] = useState<AutomationZeile[] | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const r = await zeitLesenAktion();
    if (r.ok) setZeilen(r.automationen); else setFehler(r.fehler);
  }, []);
  useEffect(() => {
    let weg = false;
    void zeitLesenAktion().then((r) => {
      if (weg) return;
      if (r.ok) setZeilen(r.automationen); else setFehler(r.fehler);
    });
    return () => { weg = true; };
  }, []);

  async function umschalten(z: AutomationZeile) {
    setLaeuft(z.schluessel);
    setMeldung(null);
    setFehler(null);
    const r = await zeitSetzenAktion({ automation: z.schluessel, an: !z.an });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setMeldung(`${z.name}: ${z.an ? "aus" : "an"}.`);
    await laden();
  }

  return (
    <section className="flaeche" aria-labelledby="ki-zeit">
      <div className="abschnitt-kopf"><h2 id="ki-zeit" className="ki-h2">Zeitgesteuert</h2></div>
      <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Das HQ erledigt das nach der Uhr, ohne KI und aus echten Zahlen. Es geht nie etwas nach außen, du bekommst nur Benachrichtigungen im HQ. Zum Start ist alles aus.</p>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {meldung ? <div role="status" className="nb ki-fuss">{meldung}</div> : null}
      {zeilen === null && !fehler ? <p className="nb ki-fuss">Lädt …</p> : null}
      {(zeilen ?? []).map((z) => (
        <div key={z.schluessel} className="zeile ki-zeile">
          <span className="ki-text"><strong>{z.name}</strong><span className="nb ki-info">{z.info}</span>{z.hinweis ? <span className="nb ki-info">{z.hinweis}</span> : null}</span>
          <div role="radiogroup" aria-label={z.name} className="ki-auswahl">
            {([false, true] as const).map((an) => (
              <button key={String(an)} type="button" role="radio" aria-checked={z.an === an} disabled={!z.moeglich || laeuft === z.schluessel} className={`ki-seg${z.an === an ? " an" : ""}`} onClick={() => { if (z.an !== an) void umschalten(z); }}>{an ? "An" : "Aus"}</button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
