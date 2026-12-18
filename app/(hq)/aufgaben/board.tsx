"use client";

import { useState } from "react";
import { nachbarStatus, ordnen } from "@/lib/aufgaben-board";
import { STATUS, STATUS_NAME, type Status } from "@/lib/aufgaben-regeln";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { Karte } from "./aufgabe-karte";

/**
 * Board (Eingang, Geplant, In Arbeit, Review, Erledigt). Verschieben geht auf drei Wegen, alle mit derselben Wirkung:
 * 1. Ziehen mit der Maus in eine andere Spalte,
 * 2. Tastatur: Leertaste „greift“ die Karte, Pfeil links/rechts verschiebt sie, Leertaste setzt ab, Escape bricht ab,
 * 3. im Detail-Panel (Status-Auswahl) und in der Liste.
 * Wer nur lesen darf (`darfSchreiben` = false), kann nichts verschieben. Der Server prüft es nochmal.
 */
export function Board({
  aufgaben, heute, gewaehlt, darfSchreiben, beiOeffnen, beiVerschieben,
}: {
  aufgaben: AufgabeKarte[]; heute: string; gewaehlt: string | null; darfSchreiben: boolean;
  beiOeffnen: (id: string) => void; beiVerschieben: (id: string, nach: Status) => void;
}) {
  const [gegriffen, setGegriffen] = useState<{ id: string; ziel: Status } | null>(null);
  const [zieht, setZieht] = useState<string | null>(null);
  const [ueber, setUeber] = useState<Status | null>(null);
  const [ansage, setAnsage] = useState("");

  function taste(a: AufgabeKarte, e: React.KeyboardEvent) {
    if (!darfSchreiben) return;
    if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      if (!gegriffen) {
        setGegriffen({ id: a.id, ziel: a.status });
        setAnsage(`${a.titel} gegriffen. Mit den Pfeiltasten links und rechts verschieben, Leertaste zum Absetzen.`);
      } else if (gegriffen.id === a.id) {
        if (gegriffen.ziel !== a.status) {
          beiVerschieben(a.id, gegriffen.ziel);
          setAnsage(`${a.titel} nach ${STATUS_NAME[gegriffen.ziel]} verschoben.`);
        }
        setGegriffen(null);
      }
    } else if (gegriffen?.id === a.id && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const ziel = nachbarStatus(gegriffen.ziel, e.key === "ArrowLeft" ? -1 : 1);
      setGegriffen({ id: a.id, ziel });
      setAnsage(`Ziel: ${STATUS_NAME[ziel]}`);
    } else if (gegriffen?.id === a.id && e.key === "Escape") {
      e.preventDefault();
      setGegriffen(null);
      setAnsage("Abgebrochen.");
    }
  }

  function ablegen(e: React.DragEvent, nach: Status) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    setUeber(null);
    setZieht(null);
    const a = aufgaben.find((x) => x.id === id);
    if (a && a.status !== nach && darfSchreiben) beiVerschieben(a.id, nach);
  }

  return (
    <>
      <div className="nur-screenreader" role="status" aria-live="polite">{ansage}</div>
      <div className="board" role="group" aria-label="Aufgaben-Board">
        {STATUS.map((st) => {
          // Beim Greifen per Tastatur zeigt die Zielspalte die Karte schon an (Vorschau), gesendet wird erst beim Absetzen
          const inSpalte = ordnen(aufgaben.filter((a) => a.status === st));
          return (
            <section
              key={st}
              className="spalte"
              aria-label={`${STATUS_NAME[st]}, ${inSpalte.length}`}
              data-spalte={st}
              data-ziel={ueber === st || gegriffen?.ziel === st}
              onDragOver={(e) => { if (darfSchreiben) { e.preventDefault(); setUeber(st); } }}
              onDragLeave={() => setUeber((u) => (u === st ? null : u))}
              onDrop={(e) => ablegen(e, st)}
            >
              <h3 className="spalte-kopf">{STATUS_NAME[st]} <span className="zahl">{inSpalte.length}</span></h3>
              {inSpalte.length === 0 ? <p className="nb" style={{ margin: 0, padding: "4px" }}>Leer</p> : null}
              {inSpalte.map((a) => (
                <Karte
                  key={a.id}
                  a={a}
                  heute={heute}
                  gewaehlt={gewaehlt === a.id}
                  gegriffen={gegriffen?.id === a.id}
                  zieht={zieht === a.id}
                  beiOeffnen={() => beiOeffnen(a.id)}
                  beiTaste={(e) => taste(a, e)}
                  beiZiehStart={(e) => {
                    if (!darfSchreiben) return e.preventDefault();
                    e.dataTransfer.setData("text/plain", a.id);
                    e.dataTransfer.effectAllowed = "move";
                    setZieht(a.id);
                  }}
                  beiZiehEnde={() => { setZieht(null); setUeber(null); }}
                />
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
