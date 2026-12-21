"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Ladeknopf } from "@/components/ladeknopf";
import { STATUS_NAME, type Status } from "@/lib/aufgaben-regeln";
import type { AufgabeAnNachricht, NachrichtDaten } from "@/lib/chat-typen";
import { uhrzeit } from "@/lib/datum";
import { NachrichtInhalt } from "./nachricht-inhalt";
import { NachrichtMenue, type ZeilenAktionen } from "./nachricht-menue";

export type { ZeilenAktionen };

/** Eine Nachricht im Verlauf oder im Thread: Avatar, Name, Uhrzeit, Text, Dateien, Reaktionen, Thread-Zähler, „…“-Menü */
export function NachrichtZeile({
  n, ich, ichName, moderator, darfSchreiben, vornamen, aktionen, markiert, istThread, aufgabe,
}: {
  n: NachrichtDaten; ich: string; ichName: string; moderator: boolean; darfSchreiben: boolean; vornamen: readonly string[];
  aktionen: ZeilenAktionen; markiert?: boolean; istThread?: boolean; aufgabe?: AufgabeAnNachricht;
}) {
  const [aendern, setAendern] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function speichernAendern() {
    if (aendern === null || laedt) return;
    setLaedt(true);
    const f = await aktionen.bearbeiten(n, aendern).finally(() => setLaedt(false));
    if (f) setFehler(f);
    else {
      setAendern(null);
      setFehler(null);
    }
  }

  return (
    <div className="nachricht" id={`n-${n.id}`} data-markiert={markiert ? "true" : undefined}>
      <Avatar name={n.autorName} farbe={n.autorFarbe} groesse={30} />
      <div className="nachricht-rumpf">
        <div className="nachricht-kopf">
          <strong>{n.autorName}</strong>
          <span className="nb">
            {uhrzeit(n.erstelltAm)}
            {n.bearbeitet ? " · bearbeitet" : ""}
            {n.angeheftet ? " · angeheftet" : ""}
            {n.geloest ? " · gelöst" : ""}
            {n.gespeichert ? " · gespeichert" : ""}
          </span>
        </div>

        {aendern !== null ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label className="nur-screenreader" htmlFor={`aendern-${n.id}`}>Nachricht bearbeiten</label>
            <textarea id={`aendern-${n.id}`} className="eing" style={{ height: 80, padding: 8 }} value={aendern} onChange={(e) => setAendern(e.target.value)} autoFocus />
            {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
            <div style={{ display: "flex", gap: 8 }}>
              <Ladeknopf className="kn voll" laedt={laedt} ladetext="Speichert …" onClick={speichernAendern}>Speichern</Ladeknopf>
              <button type="button" className="kn" onClick={() => { setAendern(null); setFehler(null); }}>Abbrechen</button>
            </div>
          </div>
        ) : (
          <NachrichtInhalt n={n} ichName={ichName} vornamen={vornamen} />
        )}

        {!n.geloescht ? (
          <div className="nachricht-fuss">
            {n.reaktionen.map((r) => (
              <button key={r.zeichen} type="button" className="reaktion" aria-pressed={r.ich} aria-label={`Reaktion ${r.zeichen}, ${r.n}`} disabled={!darfSchreiben} onClick={() => aktionen.reagieren(n, r.zeichen)}>
                {r.zeichen} {r.n}
              </button>
            ))}
            {aufgabe ? (
              <Link className="kn" style={{ height: 24 }} href={`/aufgaben?aufgabe=${aufgabe.id}`}>
                PRE-{aufgabe.nummer} · {STATUS_NAME[aufgabe.status as Status] ?? aufgabe.status}
              </Link>
            ) : null}
            {!istThread && aktionen.thread && n.antworten > 0 ? (
              <button type="button" className="kn" style={{ height: 24 }} onClick={() => aktionen.thread?.(n)}>
                {n.antworten} {n.antworten === 1 ? "Antwort" : "Antworten"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!n.geloescht && aendern === null ? (
        <NachrichtMenue n={n} eigene={n.autorId === ich} moderator={moderator} darfSchreiben={darfSchreiben} istThread={Boolean(istThread)} aktionen={aktionen} beiAendern={() => setAendern(n.text)} />
      ) : null}
    </div>
  );
}
