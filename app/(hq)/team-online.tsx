"use client";

import { Avatar } from "@/components/avatar";
import { useEchtzeit } from "@/components/echtzeit-client";
import { onlineText } from "@/lib/heute-regeln";
import type { Mitglied, VerlaufZeile } from "@/lib/heute";
import { vorZeit } from "@/lib/heute-regeln";

/**
 * „Team online“: Wer gerade verbunden ist, kommt live über die Echtzeit-Verbindung (ohne Datenbank, ohne Neuladen).
 * Der Status steht als Punkt UND Wort („online“/„offline“), nie nur als Farbe. Darunter der Verlauf.
 */
export function TeamOnline({ team, verlauf, jetztIso }: { team: Mitglied[]; verlauf: VerlaufZeile[]; jetztIso: string }) {
  const { online } = useEchtzeit();
  const anzahl = team.filter((m) => online.has(m.id)).length;
  const jetzt = new Date(jetztIso);
  return (
    <section className="flaeche" aria-labelledby="h-team">
      <div className="abschnitt-kopf">
        <h2 id="h-team">Team</h2>
        <span className="nb" data-testid="online-zahl">{onlineText(anzahl, team.length)}</span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: "10px 14px", display: "flex", flexWrap: "wrap", gap: 8, borderBottom: verlauf.length ? "1px solid var(--ln)" : 0 }}>
        {team.map((m) => {
          const an = online.has(m.id);
          return (
            <li key={m.id} className="team-person" data-online={an}>
              <Avatar name={m.name} farbe={m.farbe} groesse={22} />
              <span>{m.name}</span>
              <span className="online-punkt" data-an={an} aria-hidden="true" />
              <span className="nb">{an ? "online" : "offline"}</span>
            </li>
          );
        })}
      </ul>
      {verlauf.length > 0 ? (
        <ul aria-label="Verlauf" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {verlauf.map((v) => (
            <li key={v.id} className="zeile" style={{ minHeight: 36, fontSize: 12 }}>
              <strong style={{ fontWeight: 600 }}>{v.wer}</strong>
              <span style={{ flex: 1 }}>{v.was}</span>
              <span className="nb">{vorZeit(new Date(v.zeit), jetzt)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
