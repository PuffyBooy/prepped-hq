"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { SucheFilter } from "@/components/suche-filter";
import { Tabelle, type Spalte } from "@/components/tabelle";
import { datumZeit } from "@/lib/datum";
import type { TeamDaten } from "./daten";

type Eintrag = TeamDaten["protokoll"][number];

const ARTEN: [string, string][] = [
  ["anmeldung", "Anmeldung"], ["konto", "Konto"], ["rolle", "Rolle"], ["recht", "Recht"], ["einladung", "Einladung"],
  ["zugang", "Zugang"], ["einstellung", "Einstellung"], ["sicherheit", "Sicherheit"], ["chat", "Chat"], ["prepped", "Prepped"], ["system", "System"],
];

/** Protokoll: alle Admin-Aktionen (1 Jahr). Suche und Art laufen am Server (URL), der Filter ist eingeklappt. */
export function ProtokollTab({ daten }: { daten: TeamDaten }) {
  const router = useRouter();
  const pfad = usePathname();
  const [suche, setSuche] = useState(daten.filter.suche);
  const [art, setArt] = useState(daten.filter.art);

  function anwenden(neueSuche: string, neueArt: string) {
    const q = new URLSearchParams({ tab: "protokoll" });
    if (neueSuche) q.set("suche", neueSuche);
    if (neueArt) q.set("art", neueArt);
    router.replace(`${pfad}?${q.toString()}`);
  }

  const spalten: Spalte<Eintrag>[] = [
    { id: "wann", titel: "Wann", zelle: (p) => <span className="nb">{datumZeit(p.zeit)}</span> },
    { id: "wer", titel: "Wer", zelle: (p) => <strong style={{ fontWeight: 600 }}>{p.werName}</strong> },
    { id: "was", titel: "Was", zelle: (p) => p.was },
    { id: "ziel", titel: "Ziel", zelle: (p) => <span className="nb">{p.ziel}</span> },
    { id: "art", titel: "Art", zelle: (p) => ARTEN.find(([k]) => k === p.art)?.[1] ?? p.art },
  ];

  return (
    <section className="flaeche" aria-labelledby="t-protokoll">
      <div className="abschnitt-kopf">
        <h2 id="t-protokoll">Protokoll</h2>
        <span className="nb">Die letzten 200 Einträge, 1 Jahr aufbewahrt.</span>
      </div>
      <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--ln)" }}>
        <SucheFilter
          wert={suche}
          beiAenderung={(w) => {
            setSuche(w);
            anwenden(w, art);
          }}
          platzhalter="Im Protokoll suchen"
          aktiveFilter={art ? 1 : 0}
        >
          <label>
            <span className="nur-screenreader">Art der Aktion</span>
            <select
              className="eing"
              value={art}
              onChange={(e) => {
                setArt(e.target.value);
                anwenden(suche, e.target.value);
              }}
            >
              <option value="">Alle Arten</option>
              {ARTEN.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </SucheFilter>
      </div>
      <Tabelle titel="Protokoll" spalten={spalten} zeilen={daten.protokoll} zeilenId={(p) => p.id} leerSatz={suche || art ? "Nichts gefunden." : "Noch keine Einträge."} />
    </section>
  );
}
