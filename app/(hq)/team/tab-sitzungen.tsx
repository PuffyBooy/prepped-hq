"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Tabelle, type Spalte } from "@/components/tabelle";
import { datumZeit } from "@/lib/datum";
import { sitzungBeendenAktion } from "./aktionen";
import type { TeamDaten } from "./daten";

type Sitzung = TeamDaten["sitzungen"][number];

/** Kurzer Gerätename aus dem User-Agent („Chrome auf macOS“); der volle Text bleibt als Tooltip */
function geraetName(ua: string | null): string {
  if (!ua) return "Unbekanntes Gerät";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const system = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return system ? `${browser} auf ${system}` : browser;
}

/**
 * Sitzungen: Gerät, Zuletzt, Beenden. Team-Recht sieht alle, sonst nur die eigenen. „Ort grob“ gibt es nicht:
 * Es wird keine IP-Ortung gebaut (Datensparsamkeit); die IP steht nur als Hinweis, wenn sie vorhanden ist.
 */
export function SitzungenTab({ daten, darfAendern }: { daten: TeamDaten; darfAendern: boolean }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);

  async function beenden(id: string) {
    setFehler(null);
    const a = await sitzungBeendenAktion({ id });
    if (!a.ok) setFehler(a.fehler);
    router.refresh();
  }

  const spalten: Spalte<Sitzung>[] = [
    { id: "wer", titel: "Person", zelle: (s) => <strong style={{ fontWeight: 600 }}>{s.kontoName}</strong> },
    { id: "geraet", titel: "Gerät", zelle: (s) => <span title={s.geraet ?? undefined}>{geraetName(s.geraet)}</span> },
    { id: "ip", titel: "IP", zelle: (s) => <span className="nb">{s.ort ?? "–"}</span> },
    { id: "zuletzt", titel: "Zuletzt", zelle: (s) => <span className="nb">{datumZeit(s.zuletzt)}</span> },
    {
      id: "aktion",
      titel: "Aktion",
      zelle: (s) =>
        s.diese ? (
          <span className="nb">diese Sitzung</span>
        ) : s.kontoId === daten.ichId || darfAendern ? (
          <button type="button" className="kn" onClick={() => beenden(s.id)} aria-label={`Sitzung von ${s.kontoName} (${geraetName(s.geraet)}) beenden`}>
            Beenden
          </button>
        ) : null,
    },
  ];

  return (
    <>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <section className="flaeche" aria-labelledby="t-sitzungen">
        <div className="abschnitt-kopf">
          <h2 id="t-sitzungen">Aktive Sitzungen ({daten.sitzungen.length})</h2>
          <span className="nb">Beenden meldet das Gerät sofort ab.</span>
        </div>
        <Tabelle titel="Aktive Sitzungen" spalten={spalten} zeilen={daten.sitzungen} zeilenId={(s) => s.id} leerSatz="Keine aktiven Sitzungen." />
      </section>
    </>
  );
}
