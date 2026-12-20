import { Leerzustand } from "@/components/leerzustand";
import type { SeitenDaten } from "@/lib/postfach-typen";

/** FAQ: Das HQ pflegt die FAQ nicht selbst; es verweist nur auf die Seite (docs/PLAN.md, Etappe 7: „sonst Link“). */
export function FaqTab() {
  return (
    <div className="pf-inhalt">
      <section className="flaeche" aria-label="FAQ">
        <div className="abschnitt-kopf"><h2>FAQ auf prepped.at/faq</h2></div>
        <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
          <p>Die FAQ pflegst du direkt auf der Prepped-Seite. Das HQ hat dafür noch keine Schnittstelle, darum gibt es hier nur den Link.</p>
          <a className="kn" href="https://prepped.at/faq" target="_blank" rel="noreferrer">FAQ auf prepped.at öffnen</a>
        </div>
      </section>
    </div>
  );
}

const zeitText = (iso: string) => new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Protokoll der Adressen (nur Owner und Admin): Anlegen, Zugriff, Signatur, gesendete Antworten */
export function ProtokollTab({ daten }: { daten: SeitenDaten }) {
  return (
    <div className="pf-inhalt">
      <section className="flaeche" aria-label="Protokoll Postfach">
        <div className="abschnitt-kopf"><h2>Protokoll</h2><span className="nb">Letzte 20 Einträge, das ganze Protokoll steht unter Team &amp; Zugänge.</span></div>
        {daten.protokoll.length === 0 ? <Leerzustand satz="Noch nichts passiert." /> : daten.protokoll.map((p) => (
          <div key={p.id} className="zeile">
            <span className="nb" style={{ width: 130 }}>{zeitText(p.zeit)}</span>
            <span className="nb" style={{ width: 90 }}>{p.wer}</span>
            <span style={{ flex: "1 1 300px" }}>{p.was}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
