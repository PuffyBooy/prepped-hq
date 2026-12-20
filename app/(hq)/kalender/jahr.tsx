"use client";

import { EBENE_NAME, MONAT_NAME, tagKurz, type Ebene } from "@/lib/kalender-regeln";
import type { KalenderEintrag } from "@/lib/kalender-typen";

/** Ebenen, die in der Jahresplanung einzeln aufgelistet werden (die großen Linien, nicht jedes Meeting) */
const PLAN_EBENEN: Ebene[] = ["release", "marketing", "abwesenheit", "social", "deadline"];
const MAX_PUNKTE = 4;
const QUARTAL_ENDE = ["31. März", "30. Juni", "30. September", "31. Dezember"];
const QUARTAL_ANFANG = ["1. Jänner", "1. April", "1. Juli", "1. Oktober"];

/** Jahresansicht: vier Quartale mit je drei Monaten; ein Klick auf einen Monat öffnet die Monatsansicht (docs/SEITEN.md) */
export function Jahr({ jahr, eintraege, beiMonat, beiOeffnen }: { jahr: number; eintraege: KalenderEintrag[]; beiMonat: (monat: number) => void; beiOeffnen: (e: KalenderEintrag) => void }) {
  return (
    <div className="kal-jahr" aria-label={`Jahresplanung ${jahr}`}>
      {[0, 1, 2, 3].map((q) => (
        <section key={q} className="kal-quartal" aria-label={`Q${q + 1} ${jahr}`}>
          <div className="kal-quartal-kopf">
            <h2>Q{q + 1} {jahr}</h2>
            <span className="nb">{QUARTAL_ANFANG[q]} – {QUARTAL_ENDE[q]}</span>
          </div>
          <div className="kal-monate">
            {[0, 1, 2].map((m) => {
              const monat = q * 3 + m + 1;
              const praefix = `${jahr}-${String(monat).padStart(2, "0")}`;
              const imMonat = eintraege.filter((e) => e.tagVon.startsWith(praefix));
              const termine = imMonat.filter((e) => e.ebene !== "deadline").length;
              const fristen = imMonat.filter((e) => e.ebene === "deadline").length;
              const punkte = imMonat.filter((e) => PLAN_EBENEN.includes(e.ebene)).slice(0, MAX_PUNKTE);
              return (
                <div key={monat} className="kal-monat-karte">
                  <button type="button" className="monat" onClick={() => beiMonat(monat)} aria-label={`${MONAT_NAME[monat - 1]} ${jahr} öffnen`}>{MONAT_NAME[monat - 1]}</button>
                  <span className="nb">{termine} {termine === 1 ? "Termin" : "Termine"} · {fristen} {fristen === 1 ? "Frist" : "Fristen"}</span>
                  {punkte.length === 0 ? <span className="nb">Noch nichts geplant.</span> : (
                    <ul className="kal-punkte">
                      {punkte.map((e) => (
                        <li key={e.schluessel}>
                          <span className="tag">{tagKurz(e.tagVon)}</span>
                          <span className="kal-punkt" data-ebene={e.ebene} aria-hidden="true" />
                          <button type="button" className="kal-mehr" style={{ textDecoration: "none", color: "var(--tx)", textAlign: "left", overflowWrap: "anywhere" }} onClick={() => beiOeffnen(e)}>
                            {e.titel} <span className="nb">({EBENE_NAME[e.ebene]})</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
