"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Leerzustand } from "@/components/leerzustand";
import { datumKurz } from "@/lib/datum";
import { einladungErneuernAktion, einladungZurueckziehenAktion, type EinladungErgebnis } from "./aktionen";
import type { TeamDaten } from "./daten";
import { EinladungErgebnisAnsicht } from "./einladung-ergebnis";

/** Offene Einladungen: „Erneut senden“ (neuer Link, der alte gilt nicht mehr) und „Zurückziehen“ */
export function OffeneEinladungen({ einladungen, darfAendern }: { einladungen: TeamDaten["einladungen"]; darfAendern: boolean }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);
  const [neuerLink, setNeuerLink] = useState<EinladungErgebnis | null>(null);

  async function erneut(id: string) {
    setFehler(null);
    const a = await einladungErneuernAktion({ id });
    if (a.ok) setNeuerLink({ link: a.link, mailGesendet: a.mailGesendet, mail: a.mail, gueltigTage: a.gueltigTage });
    else setFehler(a.fehler);
    router.refresh();
  }

  async function zurueck(id: string) {
    setFehler(null);
    const a = await einladungZurueckziehenAktion({ id });
    if (!a.ok) setFehler(a.fehler);
    router.refresh();
  }

  return (
    <section className="flaeche" aria-labelledby="t-einladungen">
      <div className="abschnitt-kopf">
        <h2 id="t-einladungen">Offene Einladungen ({einladungen.length})</h2>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>
          {fehler}
        </div>
      ) : null}
      {einladungen.length === 0 ? (
        <Leerzustand satz="Keine offenen Einladungen." />
      ) : (
        einladungen.map((e) => (
          <div key={e.id} className="zeile">
            <span style={{ flex: "1 1 220px" }}>
              <strong style={{ fontWeight: 600 }}>{e.mail}</strong>
              <span className="nb" style={{ display: "block" }}>
                {e.rolleName}
                {e.bereiche.length ? ` · ${e.bereiche.join(", ")}` : ""} · Link gilt bis {datumKurz(e.gueltigBis)}
                {e.bis ? ` · Zugang bis ${datumKurz(e.bis)}` : ""} · {e.gesendet ? "Mail verschickt" : "noch keine Mail"}
              </span>
            </span>
            {darfAendern ? (
              <span style={{ display: "inline-flex", gap: 6 }}>
                <button type="button" className="kn" onClick={() => erneut(e.id)}>
                  Erneut senden
                </button>
                <button type="button" className="kn" onClick={() => zurueck(e.id)}>
                  Zurückziehen
                </button>
              </span>
            ) : null}
          </div>
        ))
      )}
      <Dialog offen={neuerLink !== null} beiSchliessen={() => setNeuerLink(null)} titel="Einladung erneut verschickt">
        {neuerLink ? <EinladungErgebnisAnsicht ergebnis={neuerLink} /> : null}
      </Dialog>
    </section>
  );
}
