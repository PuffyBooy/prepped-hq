import Link from "next/link";
import { Leerzustand } from "@/components/leerzustand";
import { bisText, datumMitTag } from "@/lib/fristen-regeln";
import type { HeuteFrist } from "@/lib/fristen/heute";

/**
 * Karte „Fristen“ auf Heute: meine Fristen der nächsten 7 Tage und überfällige (überfällige in Rot). Jede Zeile führt zum
 * Antrag bzw. zur Seite, wenn die Person sie sehen darf; sonst steht die Frist ohne Link da.
 */
export function FristenHeute({ daten, heute }: { daten: { fristen: HeuteFrist[]; gesamt: number; ueberfaellig: number; darfSeite: boolean }; heute: string }) {
  return (
    <section className="flaeche" aria-labelledby="h-fristen">
      <div className="abschnitt-kopf">
        <h2 id="h-fristen">Fristen</h2>
        {daten.ueberfaellig > 0 ? <span className="nb" style={{ color: "var(--kritisch)", fontWeight: 600 }}>{daten.ueberfaellig} überfällig</span> : null}
        {daten.darfSeite ? <Link href="/foerderungen" className="kn" style={{ height: 26 }}>Alle Fristen</Link> : null}
      </div>
      {daten.fristen.length === 0 ? (
        <Leerzustand satz="In den nächsten 7 Tagen ist für dich keine Frist fällig." />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {daten.fristen.map((f) => {
            const titel = (
              <>
                <strong>{f.titel}</strong>
                {f.antragName ? <span className="nb"> · {f.antragName}</span> : null}
              </>
            );
            return (
              <li key={f.id} className="zeile">
                {daten.darfSeite ? (
                  <Link href={f.antragId ? `/foerderungen?antrag=${f.antragId}` : "/foerderungen"} style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{titel}</Link>
                ) : (
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{titel}</span>
                )}
                <span className="nb" style={f.ueberfaellig ? { color: "var(--kritisch)", fontWeight: 600 } : undefined}>{datumMitTag(f.datum)} · {bisText(f.datum, heute)}</span>
              </li>
            );
          })}
          {daten.gesamt > daten.fristen.length ? <li className="zeile"><span className="nb">und {daten.gesamt - daten.fristen.length} weitere</span></li> : null}
        </ul>
      )}
    </section>
  );
}
