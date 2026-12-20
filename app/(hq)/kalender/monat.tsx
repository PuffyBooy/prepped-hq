"use client";

import { feiertag, imMonat, liegtAm, nachBeginn, tagLang, WOCHENTAG_KURZ, wochentag } from "@/lib/kalender-regeln";
import type { KalenderEintrag } from "@/lib/kalender-typen";

const MAX_CHIPS = 3;

/** Monatsansicht: Chips je Tag, „+ n weitere“ führt in die Woche dieses Tages, die Tageszahl legt einen Termin an */
export function Monat({
  raster, jahr, monat, eintraege, heute, darfSchreiben, beiTag, beiOeffnen, beiMehr,
}: {
  raster: string[]; jahr: number; monat: number; eintraege: KalenderEintrag[]; heute: string; darfSchreiben: boolean;
  beiTag: (tag: string) => void; beiOeffnen: (e: KalenderEintrag) => void; beiMehr: (tag: string) => void;
}) {
  return (
    <section aria-label="Monatsansicht" className="kal-monat">
      <div className="kal-monat-raster">
        {WOCHENTAG_KURZ.map((w) => <div key={w} className="zt kal-monat-kopf">{w}</div>)}
        {raster.map((tag) => {
          const liste = eintraege.filter((e) => liegtAm(e, tag)).sort(nachBeginn);
          const mehr = liste.length - MAX_CHIPS;
          return (
            <div key={tag} className="kal-zelle" data-fremd={!imMonat(tag, jahr, monat)}>
              <div className="kal-zelle-kopf">
                <button type="button" className="kal-zelle-nr" data-heute={tag === heute} disabled={!darfSchreiben} aria-label={`Neuer Termin am ${WOCHENTAG_KURZ[wochentag(tag)]}, ${tagLang(tag)}`} onClick={() => beiTag(tag)}>
                  {Number(tag.slice(8, 10))}
                </button>
                <span className="nb" style={{ fontSize: 10.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{feiertag(tag) ?? ""}</span>
              </div>
              {liste.slice(0, mehr > 0 ? MAX_CHIPS - 1 : MAX_CHIPS).map((e) => (
                <button key={e.schluessel + tag} type="button" className="kal-chip" data-ebene={e.ebene} onClick={() => beiOeffnen(e)} title={e.titel}>
                  {e.ganztag ? "" : `${e.startUhr} `}{e.titel}
                </button>
              ))}
              {mehr > 0 ? <button type="button" className="kal-mehr" onClick={() => beiMehr(tag)}>+ {mehr + 1} weitere</button> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
