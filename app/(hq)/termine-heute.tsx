import Link from "next/link";
import { Leerzustand } from "@/components/leerzustand";
import type { HeuteTermin } from "@/lib/kalender/lesen";

/**
 * Karte „Kalender“ auf Heute: die heutigen Termine (HQ-Termine und Google-Termine; fremde private Google-Termine nur als
 * „Beschäftigt“). Vorbei = grau. Jede Zeile führt in den Kalender, wenn die Person ihn sehen darf.
 */
export function TermineHeute({ daten, heute }: { daten: { termine: HeuteTermin[]; darfSeite: boolean; darfSchreiben: boolean }; heute: string }) {
  return (
    <section className="flaeche" aria-labelledby="h-termine">
      <div className="abschnitt-kopf">
        <h2 id="h-termine">Heutige Termine</h2>
        {daten.darfSeite ? <Link href="/kalender" className="kn" style={{ height: 26 }}>Kalender</Link> : null}
      </div>
      {daten.termine.length === 0 ? (
        <Leerzustand
          satz="Heute stehen keine Termine an."
          aktion={daten.darfSchreiben ? <Link href="/kalender?neu=1" className="kn">Termin anlegen</Link> : undefined}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {daten.termine.map((t) => {
            const inhalt = (
              <>
                <span className="nb" style={{ width: 92, flex: "0 0 auto" }}>{t.zeit}</span>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontWeight: t.beschaeftigt ? 400 : 600 }}>{t.titel}</span>
              </>
            );
            return (
              <li key={t.schluessel} className="zeile" style={t.vorbei ? { color: "var(--mu)" } : undefined}>
                {daten.darfSeite ? (
                  <Link href={`/kalender?tag=${heute}${t.beschaeftigt ? "" : `&termin=${t.id}`}`} style={{ display: "flex", gap: 12, flex: 1, minWidth: 0, color: "inherit" }}>{inhalt}</Link>
                ) : inhalt}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
