"use client";

import {
  blockLage, feiertag, istSchultag, liegtAm, minuten, nachBeginn, RASTER_ANFANG, RASTER_ENDE, SCHULE_BIS, spaltenAnordnen, STUNDE_PX, tagKurz, tagLang,
  WOCHENTAG_KURZ, wochentag, zeitText,
} from "@/lib/kalender-regeln";
import type { KalenderEintrag, KalenderPerson } from "@/lib/kalender-typen";

const STUNDEN = Array.from({ length: RASTER_ENDE - RASTER_ANFANG }, (_, i) => RASTER_ANFANG + i);
const pad = (n: number) => String(n).padStart(2, "0");

/** Wochenansicht: ganztägige Termine oben, darunter das Stundenraster. Klick in einen freien Slot legt dort einen Termin an. */
export function Woche({
  tage, eintraege, heute, schulePersonen, zeigeSchule, darfSchreiben, beiSlot, beiOeffnen,
}: {
  tage: string[]; eintraege: KalenderEintrag[]; heute: string; schulePersonen: KalenderPerson[]; zeigeSchule: boolean; darfSchreiben: boolean;
  beiSlot: (tag: string, stunde: number) => void; beiOeffnen: (e: KalenderEintrag) => void;
}) {
  const schuleName = schulePersonen.map((s) => s.name.split(/\s+/)[0]).join(" und ");
  return (
    <>
      <section aria-label="Wochenansicht" className="kal-woche">
        <div className="kal-woche-innen">
          <div className="kal-reihe">
            <div className="kal-spur" />
            {tage.map((tag) => (
              <div key={tag} className="kal-tag kal-tag-kopf">
                <span className="nb">{WOCHENTAG_KURZ[wochentag(tag)]}</span>
                <strong className="nr" data-heute={tag === heute} aria-label={tagLang(tag)}>{Number(tag.slice(8, 10))}</strong>
                <div className="nb" style={{ minHeight: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{feiertag(tag) ?? ""}</div>
              </div>
            ))}
          </div>
          <div className="kal-reihe">
            <div className="kal-spur">ganzt.</div>
            {tage.map((tag) => (
              <div key={tag} className="kal-tag kal-tag-ganz">
                {eintraege.filter((e) => e.ganztag && liegtAm(e, tag)).sort(nachBeginn).map((e) => (
                  <button key={e.schluessel} type="button" className="kal-chip" data-ebene={e.ebene} onClick={() => beiOeffnen(e)} title={e.titel}>{e.titel}</button>
                ))}
              </div>
            ))}
          </div>
          <div className="kal-reihe">
            <div className="kal-spur" style={{ padding: 0 }}>
              {STUNDEN.map((h) => <div key={h} className="kal-stunde">{pad(h)}:00</div>)}
            </div>
            {tage.map((tag) => {
              const heutige = eintraege.filter((e) => !e.ganztag && liegtAm(e, tag)).sort(nachBeginn);
              const lagen = heutige.map((e) => {
                const l = blockLage(e, tag);
                const von = tag === e.tagVon ? minuten(e.startUhr) : 0;
                const bis = tag === e.tagBis ? (minuten(e.endeUhr) || 24 * 60) : 24 * 60;
                return { ...l, von, bis };
              });
              const spalten = spaltenAnordnen(lagen);
              const schulHoehe = (minuten(SCHULE_BIS) / 60 - RASTER_ANFANG) * STUNDE_PX;
              return (
                <div key={tag} className="kal-tag kal-tag-raster">
                  {STUNDEN.map((h) => (
                    <button key={h} type="button" className="kal-slot" disabled={!darfSchreiben} aria-label={`Neuer Termin am ${WOCHENTAG_KURZ[wochentag(tag)]}, ${tagLang(tag)} um ${pad(h)}:00`} onClick={() => beiSlot(tag, h)} />
                  ))}
                  {zeigeSchule && schulePersonen.length > 0 && istSchultag(tag) ? (
                    <div aria-hidden="true" className="kal-schule" style={{ height: schulHoehe }}>{schuleName}: Schule</div>
                  ) : null}
                  {heutige.map((e, i) => {
                    const l = lagen[i];
                    const s = spalten[i];
                    if (!l || !s) return null;
                    return (
                      <button
                        key={e.schluessel} type="button" className="kal-block" data-ebene={e.ebene} onClick={() => beiOeffnen(e)}
                        title={`${e.titel} (${zeitText(e)})`}
                        style={{ top: l.oben, height: l.hoehe, left: `calc(${(s.spalte / s.spalten) * 100}% + 1px)`, width: `calc(${100 / s.spalten}% - 2px)` }}
                      >
                        <span className="titel">{e.schule ? "! " : ""}{e.titel}</span>
                        <span className="zeit">{zeitText(e)}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <p className="nb" style={{ margin: "8px 2px 0" }}>
        {darfSchreiben ? "Klick in einen freien Slot legt dort einen Termin an. " : ""}
        {zeigeSchule && schulePersonen.length > 0 ? `Graue Fläche: ${schuleName} ist Mo–Fr bis ${SCHULE_BIS} in der Schule. Ein Ausrufezeichen vor dem Titel warnt vor einer Überschneidung. ` : ""}
        {tage[0] && tage[6] ? `${tagKurz(tage[0])}–${tagKurz(tage[6])}` : ""}
      </p>
    </>
  );
}
