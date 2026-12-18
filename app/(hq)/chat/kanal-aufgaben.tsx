"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEchtzeit } from "@/components/echtzeit-client";
import { Ladezustand } from "@/components/leerzustand";
import { STATUS, STATUS_NAME } from "@/lib/aufgaben-regeln";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { KartenInfo } from "../aufgaben/aufgabe-karte";
import { proKanalAktion } from "../aufgaben/aktionen";

/**
 * Reiter „Aufgaben“ im Kanal (Entwurf B): Aufgaben dieses Kanals, nach Status gruppiert, Herkunft verlinkt. Jede Zeile
 * führt ins Detail auf der Aufgaben-Seite. Neue Aufgaben entstehen mit „Als Aufgabe“ an einer Nachricht.
 */
export function KanalAufgaben({ kanalId }: { kanalId: string }) {
  const { hoeren, verbunden } = useEchtzeit();
  const [d, setD] = useState<{ aufgaben: AufgabeKarte[]; heute: string } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const a = await proKanalAktion({ kanalId });
    if (a.ok) {
      setD({ aufgaben: a.aufgaben, heute: a.heute });
      setFehler(null);
    } else setFehler(a.fehler);
  }, [kanalId]);
  const aktuell = useRef(laden);
  useEffect(() => {
    aktuell.current = laden;
  });
  useEffect(() => {
    void aktuell.current();
  }, [kanalId, verbunden]);
  useEffect(() => hoeren("aufgabe", () => void aktuell.current()), [hoeren]);

  if (fehler) return <div role="alert" className="fehler">{fehler}</div>;
  if (!d) return <Ladezustand />;
  if (d.aufgaben.length === 0) {
    return <p className="nb" role="status">In diesem Kanal gibt es noch keine Aufgaben. „…“ an einer Nachricht, dann „Als Aufgabe“.</p>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {STATUS.map((st) => {
        const xs = d.aufgaben.filter((a) => a.status === st);
        if (xs.length === 0) return null;
        return (
          <section key={st} aria-label={`${STATUS_NAME[st]}, ${xs.length}`}>
            <h3 className="zt">{STATUS_NAME[st]} {xs.length}</h3>
            {xs.map((a) => (
              <Link key={a.id} href={`/aufgaben?aufgabe=${a.id}`} className="karte" style={{ marginTop: 6, textDecoration: "none" }}>
                <span className="karte-titel">{a.titel}</span>
                <KartenInfo a={a} heute={d.heute} />
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}
