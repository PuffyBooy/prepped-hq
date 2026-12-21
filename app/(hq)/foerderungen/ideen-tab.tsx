import { useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { Leerzustand } from "@/components/leerzustand";
import { ANTRAG_ART_NAME } from "@/lib/fristen-regeln";
import type { AntragZeile } from "@/lib/fristen-typen";

/** Ideen & mögliche Programme: „In Arbeit nehmen“ macht daraus einen Antrag, „Verwerfen“ löscht die Idee (nach Rückfrage) */
export function IdeenTab({
  ideen, darfSchreiben, beiOeffnen, beiStarten, beiVerwerfen, beiNeu, laeuft,
}: { ideen: AntragZeile[]; darfSchreiben: boolean; beiOeffnen: (id: string) => void; beiStarten: (id: string) => void; beiVerwerfen: (id: string) => void; beiNeu: () => void; laeuft: string | null }) {
  const [sicher, setSicher] = useState<string | null>(null);
  return (
    <div className="fr-inhalt">
      <section className="flaeche" aria-labelledby="ideen-h">
        <div className="fr-monat-kopf">
          <h2 id="ideen-h">Ideen &amp; mögliche Programme</h2>
          <span className="nb">noch nicht entschieden</span>
        </div>
        {ideen.length === 0 ? (
          <Leerzustand satz="Gerade keine offenen Ideen." aktion={darfSchreiben ? <button type="button" className="kn" onClick={beiNeu}>Idee eintragen</button> : undefined} />
        ) : (
          ideen.map((i) => (
            <div key={i.id} className="fr-zeile">
              <span className="fr-titel">
                <button type="button" className="fr-link" onClick={() => beiOeffnen(i.id)}>{i.programm}</button>
                <span className="nb">{[i.stelle, ANTRAG_ART_NAME[i.art], i.betrag, i.zustaendigName ? `Verantwortlich: ${i.zustaendigName}` : null].filter(Boolean).join(" · ")}</span>
              </span>
              {darfSchreiben ? (
                <>
                  <Ladeknopf style={{ height: 28 }} laedt={laeuft === `starten-${i.id}`} disabled={laeuft !== null} onClick={() => beiStarten(i.id)}>In Arbeit nehmen</Ladeknopf>
                  {sicher === i.id ? (
                    <Ladeknopf style={{ height: 28 }} laedt={laeuft === `verwerfen-${i.id}`} disabled={laeuft !== null} onClick={() => { setSicher(null); beiVerwerfen(i.id); }}>Wirklich verwerfen</Ladeknopf>
                  ) : (
                    <button type="button" className="kn" style={{ height: 28 }} onClick={() => setSicher(i.id)}>Verwerfen</button>
                  )}
                </>
              ) : null}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
