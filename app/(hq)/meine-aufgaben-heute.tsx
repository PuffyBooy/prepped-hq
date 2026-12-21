"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { useMeldung } from "@/components/meldungen";
import { Leerzustand } from "@/components/leerzustand";
import { fristText, PRIO_NAME, preNummer, STATUS_NAME, type Status } from "@/lib/aufgaben-regeln";
import type { HeuteAufgabe } from "@/lib/aufgaben/heute";
import { statusAktion } from "./aufgaben/aktionen";

/**
 * „Meine Aufgaben heute“ (docs/SEITEN.md): fällig heute oder überfällig, überfällige in Rot. Jede Zeile führt zur Aufgabe.
 * Ohne Recht „Aufgaben“ steht hier ein ehrlicher Satz statt einer leeren Liste.
 * „Erledigt“ in der Zeile wirkt sofort (die Zeile verschwindet), danach steht in der Meldungs-Leiste „Rückgängig“.
 * Bei einem Fehler (z. B. kein Schreibrecht) kommt die Zeile zurück. Das Recht prüft der Server in der Action.
 */
export function MeineAufgabenHeute({ daten, heute, darfAufgaben }: { daten: { aufgaben: HeuteAufgabe[]; gesamt: number; ueberfaellig: number }; heute: string; darfAufgaben: boolean }) {
  const router = useRouter();
  const meldung = useMeldung();
  const [, uebergang] = useTransition();
  // Optimistisch: erledigte Zeilen sofort ausblenden, bis die Seite den neuen Stand geladen hat
  const [weg, setWeg] = useState<ReadonlySet<string>>(new Set());
  const [laeuft, setLaeuft] = useState<string | null>(null);

  const aendereWeg = (id: string, ausblenden: boolean) => setWeg((alt) => { const neu = new Set(alt); if (ausblenden) neu.add(id); else neu.delete(id); return neu; });
  const neuLaden = () => uebergang(() => router.refresh());

  async function erledigen(a: HeuteAufgabe) {
    setLaeuft(a.id);
    aendereWeg(a.id, true);
    const r = await statusAktion({ id: a.id, status: "erledigt" });
    setLaeuft(null);
    if (!r.ok) {
      aendereWeg(a.id, false);
      meldung({ text: r.fehler, art: "fehler" });
      return;
    }
    meldung({
      text: `${preNummer(a.nummer)} erledigt`,
      rueckgaengig: async () => {
        const z = await statusAktion({ id: a.id, status: r.von });
        if (z.ok) { aendereWeg(a.id, false); neuLaden(); return { ok: true }; }
        return { ok: false, fehler: z.fehler };
      },
    });
    neuLaden();
  }

  const sichtbar = daten.aufgaben.filter((a) => !weg.has(a.id));
  const verborgen = daten.aufgaben.length - sichtbar.length;
  const ueberfaellig = daten.ueberfaellig - daten.aufgaben.filter((a) => weg.has(a.id) && a.ueberfaellig).length;
  const gesamt = daten.gesamt - verborgen;
  return (
    <section className="flaeche" aria-labelledby="h-aufgaben">
      <div className="abschnitt-kopf">
        <h2 id="h-aufgaben">Meine Aufgaben heute</h2>
        {ueberfaellig > 0 ? <span className="nb" style={{ color: "var(--kritisch)", fontWeight: 600 }}>{ueberfaellig} überfällig</span> : null}
        {darfAufgaben ? <Link href="/aufgaben" className="kn" style={{ height: 26 }}>Alle Aufgaben</Link> : null}
      </div>
      {!darfAufgaben ? (
        <p className="bald" style={{ margin: 0 }}>Für dich gibt es hier keine Aufgaben.</p>
      ) : sichtbar.length === 0 && gesamt <= 0 ? (
        <Leerzustand satz="Heute ist nichts fällig. Nichts ist überfällig." aktion={<Link href="/aufgaben" className="kn">Zu den Aufgaben</Link>} />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {sichtbar.map((a) => (
            <li key={a.id} className="zeile">
              <Link href={`/aufgaben?aufgabe=${a.id}`} style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                <strong>{preNummer(a.nummer)}</strong> {a.titel}
              </Link>
              <span className="nb" style={a.ueberfaellig ? { color: "var(--kritisch)", fontWeight: 600 } : undefined}>{fristText(a.frist, heute)}</span>
              {a.prio === "hoch" ? <span className="prio-hoch">{PRIO_NAME.hoch}</span> : null}
              <span className="nb">{STATUS_NAME[a.status as Status] ?? a.status}</span>
              <Ladeknopf className="kn" style={{ height: 26 }} laedt={laeuft === a.id} ladetext="Speichert …" onClick={() => void erledigen(a)} aria-label={`${preNummer(a.nummer)} erledigt setzen`}>Erledigt</Ladeknopf>
            </li>
          ))}
          {gesamt > sichtbar.length ? <li className="zeile"><span className="nb">und {gesamt - sichtbar.length} weitere</span></li> : null}
        </ul>
      )}
    </section>
  );
}
