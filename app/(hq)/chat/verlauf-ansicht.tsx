"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Ladezustand } from "@/components/leerzustand";
import { tagLabel, tagSchluessel } from "@/lib/chat-regeln";
import type { AufgabeAnNachricht, NachrichtDaten } from "@/lib/chat-typen";
import { zuNachrichtenAktion } from "../aufgaben/aktionen";
import { gelesenAktion, verlaufLadenAktion } from "./aktionen";
import { NachrichtZeile, type ZeilenAktionen } from "./nachricht-zeile";

/**
 * Verlauf eines Kanals: die neuesten 50 Nachrichten, „Ältere laden“ holt die davor. Neue Nachrichten kommen über die
 * Echtzeit-Verbindung: Sie meldet nur „in diesem Kanal hat sich etwas geändert“, der Browser holt den Stand selbst
 * (mit seinen eigenen Rechten). Nach jeder (Neu-)Verbindung wird ebenfalls frisch geladen, damit nichts fehlt.
 * Am unteren Rand bleibt der Verlauf kleben, solange man dort ist; liest man weiter oben, springt er nicht.
 */
export function VerlaufAnsicht({
  kanalId, ich, ichName, moderator, darfSchreiben, vornamen, aktionen, markiert, beiAktualisiert, version,
}: {
  kanalId: string; ich: string; ichName: string; moderator: boolean; darfSchreiben: boolean; vornamen: readonly string[];
  aktionen: ZeilenAktionen; markiert: string | null; beiAktualisiert: () => void; version: number;
}) {
  const { hoeren, verbunden } = useEchtzeit();
  const [nachrichten, setNachrichten] = useState<NachrichtDaten[] | null>(null);
  const [mehr, setMehr] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [aufgaben, setAufgaben] = useState<Record<string, AufgabeAnNachricht>>({});
  const behaelter = useRef<HTMLDivElement>(null);
  const unten = useRef(true);
  const erster = useRef(true);

  const geladen = useRef(false);
  const laden = useCallback(async () => {
    const a = await verlaufLadenAktion({ kanalId });
    if (!a.ok) return setFehler(true);
    setFehler(false);
    // Ältere, schon nachgeladene Nachrichten bleiben erhalten; die neuesten 50 werden ersetzt. Ob es noch ältere gibt,
    // sagt nur das erste Laden (danach bestimmt „Ältere laden“ das selbst).
    const grenze = a.nachrichten[0] ? new Date(a.nachrichten[0].erstelltAm).getTime() : Infinity;
    setNachrichten((alt) => [...(alt ?? []).filter((x) => new Date(x.erstelltAm).getTime() < grenze), ...a.nachrichten]);
    if (!geladen.current) setMehr(a.mehr);
    geladen.current = true;
    // Aufgaben zu den Nachrichten („PRE-141 · Review“): eine zweite Abfrage, damit der Verlauf nicht auf sie warten muss
    void zuNachrichtenAktion({ ids: a.nachrichten.map((n) => n.id) }).then((r) => {
      if (r.ok) setAufgaben((alt) => ({ ...alt, ...r.aufgaben }));
    });
    void gelesenAktion({ kanalId }).then(beiAktualisiert);
  }, [kanalId, beiAktualisiert]);

  const laden2 = useRef(laden);
  useEffect(() => {
    laden2.current = laden;
  });
  // Beim Öffnen, nach jeder Aktion der Seite (`version`) und nach jeder (Neu-)Verbindung
  useEffect(() => {
    void laden2.current();
  }, [kanalId, version, verbunden]);
  // Ändert sich eine Aufgabe (Status, neu angelegt), holt der Verlauf die Chips an den Nachrichten neu
  useEffect(() => hoeren("aufgabe", () => void laden2.current()), [hoeren]);
  useEffect(() => hoeren("chat", (d) => {
    const id = (d as { id?: string } | null)?.id;
    if (id === kanalId) void laden2.current();
  }), [hoeren, kanalId]);

  async function aeltere() {
    const erste = nachrichten?.[0];
    if (!erste) return;
    const a = await verlaufLadenAktion({ kanalId, vor: erste.erstelltAm });
    if (!a.ok) return setFehler(true);
    setNachrichten((alt) => [...a.nachrichten, ...(alt ?? [])]);
    setMehr(a.mehr);
  }

  // Nach unten scrollen: beim ersten Laden immer, danach nur, wenn man schon unten war oder selbst geschrieben hat
  useLayoutEffect(() => {
    const el = behaelter.current;
    if (!el || !nachrichten) return;
    if (erster.current || unten.current) el.scrollTop = el.scrollHeight;
    erster.current = false;
  }, [nachrichten]);
  useEffect(() => {
    erster.current = true;
    geladen.current = false;
  }, [kanalId]);
  // Zur Nachricht aus einer Benachrichtigung springen
  useEffect(() => {
    if (markiert && nachrichten) document.getElementById(`n-${markiert}`)?.scrollIntoView({ block: "center" });
  }, [markiert, nachrichten]);

  if (fehler && !nachrichten) return <div role="alert" className="fehler" style={{ margin: 14 }}>Der Verlauf konnte nicht geladen werden.</div>;
  if (!nachrichten) return <Ladezustand />;

  return (
    <div className="chat-verlauf" ref={behaelter} role="log" aria-label="Nachrichten" aria-live="polite" onScroll={(e) => {
      const el = e.currentTarget;
      unten.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    }}>
      {mehr ? <button type="button" className="kn" style={{ alignSelf: "center", margin: "6px 0" }} onClick={aeltere}>Ältere laden</button> : null}
      {nachrichten.length === 0 ? <p className="nb" style={{ margin: "auto", textAlign: "center" }}>Hier ist noch nichts geschrieben. Schreib die erste Nachricht.</p> : null}
      {nachrichten.map((n, i) => {
        // Tagestrenner vor der ersten Nachricht eines Tages (Vergleich mit der Nachricht davor, Wiener Zeit)
        const davor = nachrichten[i - 1];
        const trenner = !davor || tagSchluessel(davor.erstelltAm) !== tagSchluessel(n.erstelltAm) ? tagLabel(n.erstelltAm) : null;
        return (
          <div key={n.id}>
            {trenner ? <div className="chat-tag" role="separator">{trenner}</div> : null}
            <NachrichtZeile n={n} ich={ich} ichName={ichName} moderator={moderator} darfSchreiben={darfSchreiben} vornamen={vornamen} aktionen={aktionen} markiert={markiert === n.id} aufgabe={aufgaben[n.id]} />
          </div>
        );
      })}
    </div>
  );
}
