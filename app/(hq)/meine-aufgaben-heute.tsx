import Link from "next/link";
import { Leerzustand } from "@/components/leerzustand";
import { fristText, PRIO_NAME, preNummer, STATUS_NAME, type Status } from "@/lib/aufgaben-regeln";
import type { HeuteAufgabe } from "@/lib/aufgaben/heute";

/**
 * „Meine Aufgaben heute“ (docs/SEITEN.md): fällig heute oder überfällig, überfällige in Rot. Jede Zeile führt zur Aufgabe.
 * Ohne Recht „Aufgaben“ steht hier ein ehrlicher Satz statt einer leeren Liste.
 */
export function MeineAufgabenHeute({ daten, heute, darfAufgaben }: { daten: { aufgaben: HeuteAufgabe[]; gesamt: number; ueberfaellig: number }; heute: string; darfAufgaben: boolean }) {
  return (
    <section className="flaeche" aria-labelledby="h-aufgaben">
      <div className="abschnitt-kopf">
        <h2 id="h-aufgaben">Meine Aufgaben heute</h2>
        {daten.ueberfaellig > 0 ? <span className="nb" style={{ color: "var(--kritisch)", fontWeight: 600 }}>{daten.ueberfaellig} überfällig</span> : null}
        {darfAufgaben ? <Link href="/aufgaben" className="kn" style={{ height: 26 }}>Alle Aufgaben</Link> : null}
      </div>
      {!darfAufgaben ? (
        <p className="bald" style={{ margin: 0 }}>Für dich gibt es hier keine Aufgaben.</p>
      ) : daten.aufgaben.length === 0 ? (
        <Leerzustand satz="Heute ist nichts fällig. Nichts ist überfällig." aktion={<Link href="/aufgaben" className="kn">Zu den Aufgaben</Link>} />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {daten.aufgaben.map((a) => (
            <li key={a.id} className="zeile">
              <Link href={`/aufgaben?aufgabe=${a.id}`} style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                <strong>{preNummer(a.nummer)}</strong> {a.titel}
              </Link>
              <span className="nb" style={a.ueberfaellig ? { color: "var(--kritisch)", fontWeight: 600 } : undefined}>{fristText(a.frist, heute)}</span>
              {a.prio === "hoch" ? <span className="prio-hoch">{PRIO_NAME.hoch}</span> : null}
              <span className="nb">{STATUS_NAME[a.status as Status] ?? a.status}</span>
            </li>
          ))}
          {daten.gesamt > daten.aufgaben.length ? <li className="zeile"><span className="nb">und {daten.gesamt - daten.aufgaben.length} weitere</span></li> : null}
        </ul>
      )}
    </section>
  );
}
