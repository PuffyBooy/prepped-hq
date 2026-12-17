"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { eigeneRolleAktion } from "./aktionen-rechte";
import type { TeamDaten } from "./daten";
import { MENUE } from "@/lib/menue";

/**
 * „So sieht das Menü für diese Rolle aus“: zeigt, welche Punkte eine Rolle sieht (nach den Rechten in der Matrix),
 * und – nur für den Owner – das Anlegen einer eigenen Rolle (startet wie „Nur lesen“).
 */
export function RollenVorschau({ daten }: { daten: TeamDaten }) {
  const router = useRouter();
  const id = useId();
  const [rolleId, setRolleId] = useState(daten.rollen.find((r) => r.schluessel === "extern")?.id ?? daten.rollen[0]?.id ?? "");
  const [neu, setNeu] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const sichtbar = new Set(daten.vorschau[rolleId] ?? []);

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    const a = await eigeneRolleAktion({ name: neu });
    if (!a.ok) {
      setFehler(a.fehler);
      return;
    }
    setNeu("");
    router.refresh();
  }

  return (
    <section className="flaeche" aria-labelledby={`${id}-t`}>
      <div className="abschnitt-kopf">
        <h2 id={`${id}-t`}>Vorschau als Rolle</h2>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className="nur-screenreader">Rolle für die Vorschau</span>
          <select className="eing" style={{ width: 200, height: 30 }} value={rolleId} onChange={(e) => setRolleId(e.target.value)}>
            {daten.rollen.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <span className="nb">So sieht das Menü für diese Rolle aus</span>
      </div>
      <ul style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "12px 14px", margin: 0, listStyle: "none" }}>
        {MENUE.flatMap((g) => g.punkte).map((p) => {
          const an = sichtbar.has(p.bereich);
          return (
            <li
              key={p.bereich}
              style={{ display: "inline-flex", gap: 6, padding: "5px 9px", borderRadius: 6, border: "1px solid var(--ln)", background: an ? "var(--fl)" : "var(--so)", color: an ? "var(--tx)" : "var(--mu)", textDecoration: an ? "none" : "line-through" }}
            >
              <span style={{ fontWeight: 500 }}>{p.name}</span>
              <span style={{ fontSize: 11, fontWeight: 600 }}>{an ? "an" : "aus"}</span>
            </li>
          );
        })}
      </ul>
      {daten.istOwner ? (
        <form onSubmit={anlegen} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "0 14px 12px" }}>
          <label className="nur-screenreader" htmlFor={`${id}-neu`}>
            Name der neuen Rolle
          </label>
          <input id={`${id}-neu`} className="eing" style={{ width: 200, height: 30 }} placeholder="z. B. Praktikant:in" value={neu} onChange={(e) => setNeu(e.target.value)} />
          <button type="submit" className="kn" disabled={neu.trim().length < 2}>
            + Eigene Rolle
          </button>
          {fehler ? (
            <span role="alert" style={{ color: "var(--kritisch)" }}>
              {fehler}
            </span>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
