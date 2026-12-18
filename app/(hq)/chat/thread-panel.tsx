"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Ladezustand } from "@/components/leerzustand";
import type { ThreadDaten } from "@/lib/chat-typen";
import { threadLadenAktion } from "./aktionen";
import { Eingabe } from "./eingabe";
import { NachrichtZeile, type ZeilenAktionen } from "./nachricht-zeile";

/**
 * Inhalt des Seitenpanels „Thread“: die Ausgangsnachricht, alle Antworten, ein Feld zum Antworten.
 * „Lösen“ markiert den Thread als erledigt (Knopf im „…“-Menü der Ausgangsnachricht und hier oben).
 * Neue Antworten kommen über die Echtzeit-Verbindung (Ereignis „chat“ mit der Kanal-ID).
 */
export function ThreadPanel({
  nachrichtId, kanalId, ich, ichName, moderator, darfSchreiben, vornamen, mitglieder, aktionen, version, beiGesendet, gesperrtGrund,
}: {
  nachrichtId: string; kanalId: string; ich: string; ichName: string; moderator: boolean; darfSchreiben: boolean;
  vornamen: readonly string[]; mitglieder: { id: string; name: string }[]; aktionen: ZeilenAktionen; version: number;
  beiGesendet: () => void; gesperrtGrund: string | null;
}) {
  const { hoeren, verbunden } = useEchtzeit();
  const [daten, setDaten] = useState<ThreadDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const ende = useRef<HTMLDivElement>(null);

  const laden = useCallback(async () => {
    const a = await threadLadenAktion({ id: nachrichtId });
    if (a.ok) {
      setDaten({ eltern: a.eltern, antworten: a.antworten });
      setFehler(null);
    } else setFehler(a.fehler);
  }, [nachrichtId]);

  const aktuell = useRef(laden);
  useEffect(() => {
    aktuell.current = laden;
  });
  useEffect(() => {
    void aktuell.current();
  }, [nachrichtId, version, verbunden]);
  useEffect(() => hoeren("chat", (d) => {
    if ((d as { id?: string } | null)?.id === kanalId) void aktuell.current();
  }), [hoeren, kanalId]);
  useEffect(() => {
    ende.current?.scrollIntoView({ block: "nearest" });
  }, [daten?.antworten.length]);

  if (fehler) return <div role="alert" className="fehler">{fehler}</div>;
  if (!daten) return <Ladezustand />;

  const zeile = (n: ThreadDaten["eltern"], istThread: boolean) => (
    <NachrichtZeile key={n.id} n={n} ich={ich} ichName={ichName} moderator={moderator} darfSchreiben={darfSchreiben} vornamen={vornamen} aktionen={aktionen} istThread={istThread} />
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {zeile(daten.eltern, false)}
      <div className="chat-tag" role="separator">{daten.antworten.length} {daten.antworten.length === 1 ? "Antwort" : "Antworten"}</div>
      {daten.antworten.map((a) => zeile(a, true))}
      <div ref={ende} />
      {daten.eltern.geloescht ? null : (
        <Eingabe kanalId={kanalId} elternId={daten.eltern.id} mitglieder={mitglieder} platzhalter="Im Thread antworten …" gesperrtGrund={gesperrtGrund} beiGesendet={beiGesendet} />
      )}
    </div>
  );
}
