"use client";

import type { KanalZeile } from "@/lib/chat-typen";

/**
 * Linke Spalte: Kanäle (ungelesen fett mit Zahl), Direktnachrichten, „Alle Kanäle“, „+ Neu“ für eine Direktnachricht.
 * „+ Kanal“ ist die EINE Haupt-Aktion der Seite und steht darum nur in der Kopfzeile (chat-seite.tsx).
 * Die Auswahl steht als Hintergrund UND Rand da (`aria-current`), nicht nur als Farbe.
 */
export function KanalListe({
  kanaele, aktiv, darfSchreiben, extern, beiWahl, beiAlle, beiNeueDirekt,
}: {
  kanaele: KanalZeile[]; aktiv: string | null; darfSchreiben: boolean; extern: boolean;
  beiWahl: (id: string) => void; beiAlle: () => void; beiNeueDirekt: () => void;
}) {
  const kanalListe = kanaele.filter((k) => k.art === "kanal");
  const dms = kanaele.filter((k) => k.art === "dm");

  const eintrag = (k: KanalZeile) => (
    <button
      key={k.id}
      type="button"
      className="chat-eintrag"
      aria-current={k.id === aktiv ? "true" : undefined}
      data-ungelesen={k.ungelesen > 0 && k.meldungen !== "stumm"}
      onClick={() => beiWahl(k.id)}
    >
      <span aria-hidden="true">{k.art === "dm" ? "@" : k.privat ? "·" : "#"}</span>
      <span className="name">{k.name}</span>
      {k.privat && k.art === "kanal" ? <span className="nb">privat</span> : null}
      {k.archiviert ? <span className="nb">archiviert</span> : null}
      {k.meldungen === "stumm" ? <span className="nb">stumm</span> : null}
      {k.ungelesen > 0 ? <span className="chat-zahl" aria-label={`${k.ungelesen} ungelesen`}>{k.ungelesen}</span> : null}
    </button>
  );

  return (
    <nav className="chat-liste" aria-label="Kanäle und Direktnachrichten">
      <div className="chat-gruppe">
        <h2 className="zt">Kanäle</h2>
      </div>
      {kanalListe.length === 0 ? <p className="nb" style={{ padding: "4px 8px" }}>Du bist in keinem Kanal.</p> : kanalListe.map(eintrag)}
      {extern ? null : <button type="button" className="chat-eintrag" onClick={beiAlle}><span aria-hidden="true">+</span><span className="name">Alle Kanäle</span></button>}

      {extern && kanalListe.length === 0 ? null : (
        <>
          <div className="chat-gruppe" style={{ marginTop: 8 }}>
            <h2 className="zt">Direktnachrichten</h2>
            {darfSchreiben && !extern ? <button type="button" className="kn" style={{ height: 26 }} onClick={beiNeueDirekt}>+ Neu</button> : null}
          </div>
          {dms.length === 0 ? <p className="nb" style={{ padding: "4px 8px" }}>Noch keine Direktnachrichten.</p> : dms.map(eintrag)}
        </>
      )}
    </nav>
  );
}
