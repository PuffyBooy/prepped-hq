import { Leerzustand } from "@/components/leerzustand";
import { bisText, datumMitTag, hatErinnerung, NAHE_TAGE, nachMonat, tageBis } from "@/lib/fristen-regeln";
import type { FristZeile } from "@/lib/fristen-typen";

/** Fristen-Leiste der nächsten 90 Tage, nach Monat gruppiert. Überfällige offene Fristen stehen zuerst und sind rot. */
export function FristenLeiste({
  fristen, heute, darfSchreiben, beiOeffnen, beiErinnern, beiNeu,
}: {
  fristen: FristZeile[]; heute: string; darfSchreiben: boolean; beiOeffnen: (f: FristZeile) => void;
  beiErinnern: (id: string, tage: number[]) => void; beiNeu: () => void;
}) {
  if (fristen.length === 0) {
    return (
      <div className="fr-inhalt">
        <div className="flaeche">
          <Leerzustand satz="In den nächsten 90 Tagen ist keine Frist eingetragen." aktion={darfSchreiben ? <button type="button" className="kn" onClick={beiNeu}>Frist eintragen</button> : undefined} />
        </div>
      </div>
    );
  }
  const ueber = fristen.filter((f) => f.datum < heute);
  const gruppen = [...(ueber.length > 0 ? [{ name: "Überfällig", fristen: ueber }] : []), ...nachMonat(fristen.filter((f) => f.datum >= heute))];
  return (
    <div className="fr-inhalt">
      {gruppen.map((g) => (
        <section key={g.name} className="flaeche" aria-label={g.name}>
          <div className="fr-monat-kopf">
            <h2>{g.name}</h2>
            <span className="nb">{g.fristen.length === 1 ? "1 Frist" : `${g.fristen.length} Fristen`}</span>
          </div>
          {g.fristen.map((f) => {
            const vorbei = f.datum < heute;
            const nah = !vorbei && tageBis(heute, f.datum) < NAHE_TAGE;
            return (
              <div key={f.id} className="fr-zeile">
                <span className="fr-datum" data-nah={nah} data-ueber={vorbei}>
                  <span>{datumMitTag(f.datum)}</span>
                  <strong>{bisText(f.datum, heute)}</strong>
                </span>
                <span className="fr-titel">
                  <button type="button" className="fr-link" onClick={() => beiOeffnen(f)}>{f.titel}</button>
                  <span className="nb">{[f.antragName, f.zustName ? `Verantwortlich: ${f.zustName}` : "ohne Verantwortliche:n"].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="fr-erinnern">
                  {[7, 1].map((n) => (
                    <label key={n}>
                      <input
                        type="checkbox" checked={hatErinnerung(f.erinnernTage, n)} disabled={!darfSchreiben}
                        onChange={(e) => beiErinnern(f.id, e.target.checked ? [...f.erinnernTage, n] : f.erinnernTage.filter((x) => x !== n))}
                      />
                      {n === 7 ? "7 Tage vorher" : "1 Tag vorher"}
                    </label>
                  ))}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
