"use client";

import { ZweistufigKnopf } from "@/components/zweistufig";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { KanalDetails } from "@/lib/chat-typen";
import { mitgliedEntfernenAktion, mitgliedHinzufuegenAktion } from "./aktionen";

/** Mitglieder eines Kanals; hinzufügen und entfernen nur für die, die den Kanal verwalten dürfen (der Server prüft es nochmal) */
export function MitgliederListe({
  kanalId, details, ich, verwalten, los,
}: {
  kanalId: string; details: KanalDetails; ich: string; verwalten: boolean;
  los: (f: () => Promise<{ ok: boolean; fehler?: string }>) => Promise<void>;
}) {
  const [wahl, setWahl] = useState("");
  return (
    <section aria-labelledby="det-mit">
      <h3 className="zt" id="det-mit">Mitglieder ({details.mitglieder.length})</h3>
      {details.mitglieder.map((m) => (
        <div key={m.id} className="zeile" style={{ padding: "6px 0" }}>
          <Avatar name={m.name} farbe={m.farbe} groesse={24} />
          <span style={{ flex: 1 }}>{m.name} <span className="nb">· {m.rolle}</span></span>
          {verwalten && m.id !== ich ? (
            <ZweistufigKnopf text="Entfernen" frage="Wirklich entfernen?" ariaLabel={`${m.name} entfernen`} ausfuehren={() => void los(() => mitgliedEntfernenAktion({ kanalId, kontoId: m.id }))} />
          ) : null}
        </div>
      ))}
      {verwalten && details.hinzufuegbar.length > 0 ? (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <label className="nur-screenreader" htmlFor="det-add">Person hinzufügen</label>
          <select id="det-add" className="eing" value={wahl} onChange={(e) => setWahl(e.target.value)}>
            <option value="">Person hinzufügen …</option>
            {details.hinzufuegbar.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.rolle})</option>)}
          </select>
          <button
            type="button"
            className="kn voll"
            disabled={!wahl}
            onClick={() => void los(async () => {
              const a = await mitgliedHinzufuegenAktion({ kanalId, kontoId: wahl });
              setWahl("");
              return a;
            })}
          >
            Hinzufügen
          </button>
        </div>
      ) : null}
    </section>
  );
}
