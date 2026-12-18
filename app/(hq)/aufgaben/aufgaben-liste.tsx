"use client";

import { ordnen } from "@/lib/aufgaben-board";
import { STATUS, STATUS_NAME, type Status } from "@/lib/aufgaben-regeln";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { KartenInfo } from "./aufgabe-karte";

/**
 * Listenansicht: alle Aufgaben untereinander, nach Status gruppiert. Jede Zeile hat „Weiter nach …“ (ein Klick, mit
 * Rückgängig) und öffnet das Detail. Das ist der Weg ohne Ziehen und ohne Tastatur-Griff, auch am Handy.
 */
export function AufgabenListe({
  aufgaben, heute, gewaehlt, darfSchreiben, beiOeffnen, beiWeiter,
}: {
  aufgaben: AufgabeKarte[]; heute: string; gewaehlt: string | null; darfSchreiben: boolean;
  beiOeffnen: (id: string) => void; beiWeiter: (a: AufgabeKarte) => void;
}) {
  return (
    <div className="flaeche">
      {STATUS.map((st: Status) => {
        const xs = ordnen(aufgaben.filter((a) => a.status === st));
        if (xs.length === 0) return null;
        return (
          <section key={st} aria-label={`${STATUS_NAME[st]}, ${xs.length}`}>
            <h3 className="abschnitt-kopf" style={{ fontSize: 13 }}>{STATUS_NAME[st]} <span className="nb">{xs.length}</span></h3>
            {xs.map((a) => (
              <div key={a.id} className="liste-zeile" data-gewaehlt={gewaehlt === a.id}>
                <button type="button" className="titel" style={{ border: 0, background: "transparent", textAlign: "left", cursor: "pointer", padding: 0, font: "inherit", color: "var(--tx)", fontWeight: a.neu ? 700 : 500 }} onClick={() => beiOeffnen(a.id)}>
                  {a.neu ? <span className="neu-marke">neu</span> : null} {a.titel}
                </button>
                <KartenInfo a={a} heute={heute} />
                {darfSchreiben ? (
                  <button type="button" className="kn" style={{ height: 26 }} onClick={() => beiWeiter(a)} aria-label={`PRE-${a.nummer} ${a.status === "erledigt" ? "wieder öffnen" : "weiter"}`}>
                    {a.status === "erledigt" ? "Wieder öffnen" : "Weiter"}
                  </button>
                ) : null}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
