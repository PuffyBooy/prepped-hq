"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { rechtAendernAktion } from "./aktionen-rechte";
import type { TeamDaten } from "./daten";

type Stufe = "voll" | "lesen" | "keins";
const NAECHSTE: Record<Stufe, Stufe> = { voll: "lesen", lesen: "keins", keins: "voll" };
const TEXT: Record<Stufe, string> = { voll: "Voll", lesen: "Lesen", keins: "Kein Zugriff" };

const BEREICH_NAME: Record<string, string> = {
  heute: "Heute", chat: "Chat", aufgaben: "Aufgaben", kalender: "Kalender", social: "Social Media", marke: "Marken-Ordner",
  postfach: "Postfach", meldungen: "Meldungen", schulen: "Schulen", wissen: "Wissen", zahlen: "Zahlen", server: "Server & Status",
  ki: "KI verbinden", bericht: "Wochenbericht", roadmap: "Roadmap & Wünsche", umfragen: "Umfragen", releases: "Releases",
  foerderungen: "Förderungen & Fristen", nutzer: "Prepped-Nutzer", team: "Team & Zugänge",
};

/**
 * Matrix Bereich × Rolle. Zelle anklicken: Voll → Lesen → Kein Zugriff. Der Owner ist gesperrt. Ändern darf nur der
 * Owner (Sonderrecht, docs/ARCHITEKTUR.md); alle anderen sehen die Matrix nur. Die Stufe steht als Wort in der
 * Zelle, nicht nur als Farbe.
 */
export function RechteMatrix({ daten }: { daten: TeamDaten }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);

  async function umschalten(rolleId: string, bereich: string, alt: Stufe) {
    setFehler(null);
    const a = await rechtAendernAktion({ rolleId, bereich, stufe: NAECHSTE[alt] });
    if (!a.ok) setFehler(a.fehler);
    router.refresh();
  }

  return (
    <section className="flaeche" aria-labelledby="t-matrix">
      <div className="abschnitt-kopf">
        <h2 id="t-matrix">Berechtigungen</h2>
        <span className="nb">{daten.istOwner ? "Zelle anklicken: Voll → Lesen → Kein Zugriff. Owner ist gesperrt." : "Nur der Owner ändert die Rechte."}</span>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>
          {fehler}
        </div>
      ) : null}
      <div className="tabelle-huelle">
        <table className="tabelle" style={{ minWidth: 760 }}>
          <caption className="nur-screenreader">Rechte-Matrix: Bereich und Rolle</caption>
          <thead>
            <tr>
              <th scope="col">Bereich</th>
              {daten.rollen.map((r) => (
                <th key={r.id} scope="col" style={{ textAlign: "center" }}>
                  {r.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {daten.bereiche.map((b) => (
              <tr key={b}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 500, textTransform: "none", letterSpacing: 0, color: "var(--tx)", fontSize: 13 }}>
                  {BEREICH_NAME[b] ?? b}
                </th>
                {daten.rollen.map((r) => {
                  const stufe = (r.schluessel === "owner" ? "voll" : (daten.stufen[r.id]?.[b] ?? "keins")) as Stufe;
                  const gesperrt = r.gesperrt || !daten.istOwner;
                  return (
                    <td key={r.id} style={{ textAlign: "center", padding: 4 }}>
                      <button
                        type="button"
                        className="kn"
                        style={{ height: 26, minWidth: 86, justifyContent: "center", fontSize: 12, fontWeight: 600, opacity: stufe === "keins" ? 0.7 : 1, cursor: gesperrt ? "not-allowed" : "pointer" }}
                        disabled={gesperrt}
                        onClick={() => umschalten(r.id, b, stufe)}
                        aria-label={`${BEREICH_NAME[b] ?? b}, ${r.name}: ${TEXT[stufe]}${r.gesperrt ? " (gesperrt)" : ""}`}
                      >
                        {TEXT[stufe]}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
