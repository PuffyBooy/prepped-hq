"use client";

import { useEffect, useState } from "react";
import { hinweisMerkenAktion } from "@/app/(hq)/hinweis-aktionen";
import { Dialog } from "@/components/dialog";
import { HINWEIS_TEXTE, type HinweisSeite } from "@/lib/hinweise-regeln";

/**
 * „Neu hier?“-Zeile: eine ruhige Zeile oben auf der Seite, einmal je Person und Seite (Muster aus Prepped).
 * „Kurz zeigen“ öffnet ein Fenster mit 2 bis 3 Punkten, × blendet die Zeile dauerhaft aus. Dazu merkt sich die Komponente,
 * dass die Seite besucht wurde (für „Erste Schritte“ auf Heute).
 */
export function SeitenHinweis({ seite, zeigen, besucht }: { seite: HinweisSeite; zeigen: boolean; besucht: boolean }) {
  const [sichtbar, setSichtbar] = useState(zeigen);
  const [offen, setOffen] = useState(false);
  const t = HINWEIS_TEXTE[seite];

  useEffect(() => {
    if (!besucht) void hinweisMerkenAktion({ id: `besucht:${seite}` });
  }, [besucht, seite]);

  function erledigt() {
    setSichtbar(false);
    setOffen(false);
    void hinweisMerkenAktion({ id: `hinweis:${seite}` });
  }

  if (!sichtbar) return null;
  return (
    <>
      <div className="hinweis-zeile" role="note">
        <span style={{ flex: 1 }}>{t.zeile}</span>
        <button type="button" className="kn voll" onClick={() => setOffen(true)} aria-haspopup="dialog">
          Kurz zeigen
        </button>
        <button type="button" className="hinweis-zu" onClick={erledigt} aria-label="Hinweis ausblenden">
          ×
        </button>
      </div>
      <Dialog offen={offen} beiSchliessen={() => setOffen(false)} titel={t.titel} fuss={<button type="button" className="kn voll" onClick={erledigt}>Verstanden</button>}>
        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8 }}>
          {t.punkte.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
