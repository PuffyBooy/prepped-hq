"use client";

import { useState } from "react";
import { useAktion } from "@/components/aktion";
import { Dialog } from "@/components/dialog";
import { Ladeknopf } from "@/components/ladeknopf";
import { Leerzustand } from "@/components/leerzustand";
import { ZweistufigKnopf } from "@/components/zweistufig";
import { datumKurz } from "@/lib/datum";
import { einladungErneuernAktion, einladungZurueckziehenAktion, type EinladungErgebnis } from "./aktionen";
import type { TeamDaten } from "./daten";
import { EinladungErgebnisAnsicht } from "./einladung-ergebnis";

/** Offene Einladungen: „Erneut senden“ (neuer Link, der alte gilt nicht mehr) und „Zurückziehen“ */
export function OffeneEinladungen({ einladungen, darfAendern }: { einladungen: TeamDaten["einladungen"]; darfAendern: boolean }) {
  const { tun, laeuft } = useAktion();
  const [neuerLink, setNeuerLink] = useState<EinladungErgebnis | null>(null);

  async function erneut(id: string) {
    const a = await einladungErneuernAktion({ id });
    if (a.ok) setNeuerLink({ link: a.link, mailGesendet: a.mailGesendet, mail: a.mail, gueltigTage: a.gueltigTage, adresse: a.adresse });
    return a;
  }

  return (
    <section className="flaeche" aria-labelledby="t-einladungen">
      <div className="abschnitt-kopf">
        <h2 id="t-einladungen">Offene Einladungen ({einladungen.length})</h2>
      </div>
      {einladungen.length === 0 ? (
        <Leerzustand satz="Keine offenen Einladungen." />
      ) : (
        einladungen.map((e) => (
          <div key={e.id} className="zeile">
            <span style={{ flex: "1 1 220px" }}>
              <strong style={{ fontWeight: 600 }}>{e.mail}</strong>
              <span className="nb" style={{ display: "block" }}>
                {e.rolleName}
                {e.postfachLokal ? ` · Adresse ${e.postfachLokal}@prepped.at` : ""}
                {e.einrichtung ? ` · ${e.einrichtung}` : ""}
                {e.bereiche.length ? ` · ${e.bereiche.join(", ")}` : ""} · Link gilt bis {datumKurz(e.gueltigBis)}
                {e.bis ? ` · Zugang bis ${datumKurz(e.bis)}` : ""} · {e.gesendet ? "Mail verschickt" : "noch keine Mail"}
              </span>
            </span>
            {darfAendern ? (
              <span style={{ display: "inline-flex", gap: 6 }}>
                <Ladeknopf laedt={laeuft} onClick={() => tun(() => erneut(e.id).then((a) => (a.ok ? { ok: true } : { ok: false, fehler: a.fehler })))}>
                  Erneut senden
                </Ladeknopf>
                <ZweistufigKnopf text="Zurückziehen" frage="Wirklich zurückziehen?" laedt={laeuft} ausfuehren={() => void tun(() => einladungZurueckziehenAktion({ id: e.id }), { ok: `Einladung an ${e.mail} zurückgezogen.` })} />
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
