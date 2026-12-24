"use client";

import { useState } from "react";
import { useAktion } from "@/components/aktion";
import { Avatar } from "@/components/avatar";
import { Ladeknopf } from "@/components/ladeknopf";
import { Status } from "@/components/status";
import { Tabelle, type Spalte } from "@/components/tabelle";
import { datumFuerFeld, datumKurz, datumZeit } from "@/lib/datum";
import { rolleAendernAktion, zugangEntfernenAktion, zugangWiederherstellenAktion, zugriffBisAktion } from "./aktionen";
import type { TeamDaten } from "./daten";
import { OffeneEinladungen } from "./offene-einladungen";
import { PersonPanel } from "./person-panel";

type Mitglied = TeamDaten["mitglieder"][number];

/** Team: Person, Rolle (direkt änderbar, wirkt sofort), 2FA, zuletzt aktiv, Zugriff bis; offene Einladungen darunter */
export function MitgliederTab({ daten, darfAendern }: { daten: TeamDaten; darfAendern: boolean }) {
  const { tun, laeuft } = useAktion();
  const [offen, setOffen] = useState<string | null>(null);

  const aktiv = daten.mitglieder.filter((m) => m.status === "aktiv");
  const ohneZfa = aktiv.filter((m) => !m.zfa).length;
  const waehlbar = daten.rollen.filter((r) => r.schluessel !== "owner" && (r.schluessel !== "admin" || daten.istOwner));

  const spalten: Spalte<Mitglied>[] = [
    {
      id: "person",
      titel: "Person",
      zelle: (m) => (
        <span className="person" style={{ opacity: m.status === "aktiv" ? 1 : 0.55 }}>
          <Avatar name={m.name} farbe={m.farbe} />
          <span style={{ display: "flex", flexDirection: "column" }}>
            <button type="button" className="fr-link name" style={{ textAlign: "left" }} onClick={() => setOffen(m.id)} aria-label={`${m.name} verwalten`}>{m.name}</button>
            <span className="nb">{m.email}</span>
          </span>
        </span>
      ),
    },
    {
      id: "rolle",
      titel: "Rolle",
      zelle: (m) => {
        const fest = m.rolleSchluessel === "owner" || (m.rolleSchluessel === "admin" && !daten.istOwner) || m.id === daten.ichId;
        if (!daten.istOwner || fest) return <span>{m.rolleName ?? "ohne Rolle"}</span>;
        return (
          <select
            className="eing"
            style={{ height: 30, minWidth: 128 }}
            aria-label={`Rolle von ${m.name}`}
            value={m.rolleId ?? ""}
            disabled={laeuft}
            onChange={(e) => tun(() => rolleAendernAktion({ kontoId: m.id, rolleId: e.target.value }), { ok: `Rolle von ${m.name} geändert.` })}
          >
            {waehlbar.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        );
      },
    },
    { id: "zfa", titel: "2FA", zelle: (m) => <Status art={m.zfa ? "ok" : "warnung"}>{m.zfa ? "an" : "aus"}</Status> },
    {
      id: "erklaerung",
      titel: "Mitarbeitererklärung",
      zelle: (m) => <Status art={m.erklaerung.offen ? "warnung" : "ok"}>{m.erklaerung.text}</Status>,
    },
    { id: "zuletzt", titel: "Zuletzt aktiv", zelle: (m) => <span className="nb">{m.zuletzt ? datumZeit(m.zuletzt) : "noch nie"}</span> },
    {
      id: "bis",
      titel: "Zugriff bis",
      zelle: (m) =>
        darfAendern && m.rolleSchluessel !== "owner" && m.id !== daten.ichId ? (
          <input
            type="date"
            className="eing"
            style={{ height: 30, width: 150 }}
            aria-label={`Zugriff bis für ${m.name}`}
            defaultValue={datumFuerFeld(m.bis)}
            onBlur={(e) => {
              if (e.target.value === datumFuerFeld(m.bis)) return;
              void tun(() => zugriffBisAktion({ kontoId: m.id, datum: e.target.value || null }), { ok: `Zugriff für ${m.name} gespeichert.` });
            }}
          />
        ) : (
          <span>{m.bis ? datumKurz(m.bis) : "unbefristet"}</span>
        ),
    },
    {
      id: "aktion",
      titel: "Aktion",
      zelle: (m) => {
        if (!darfAendern || m.rolleSchluessel === "owner" || m.id === daten.ichId) return null;
        if (m.rolleSchluessel === "admin" && !daten.istOwner) return null;
        return m.status === "aktiv" ? (
          <Ladeknopf laedt={laeuft} onClick={() => tun(() => zugangEntfernenAktion({ kontoId: m.id }), { ok: `Zugang von ${m.name} entfernt.`, rueckgaengig: () => zugangWiederherstellenAktion({ kontoId: m.id }) })}>
            Zugang entfernen
          </Ladeknopf>
        ) : (
          <Ladeknopf laedt={laeuft} onClick={() => tun(() => zugangWiederherstellenAktion({ kontoId: m.id }), { ok: `Zugang von ${m.name} wiederhergestellt.`, rueckgaengig: () => zugangEntfernenAktion({ kontoId: m.id }) })}>
            Wiederherstellen
          </Ladeknopf>
        );
      },
    },
  ];

  return (
    <>
      {ohneZfa > 0 ? (
        <div className="meldung" role="status">
          {ohneZfa} {ohneZfa === 1 ? "Konto hat" : "Konten haben"} noch keine 2FA (freiwillig). Unter „Rechte“ kann der Owner sie für alle zur Pflicht machen.
        </div>
      ) : null}
      <section className="flaeche" aria-labelledby="t-mitglieder">
        <div className="abschnitt-kopf">
          <h2 id="t-mitglieder">Mitglieder ({aktiv.length} aktiv)</h2>
          <span className="nb">Rollenwechsel wirkt sofort und steht im Protokoll. Team-Konten sind getrennt von Prepped-Schülerkonten.</span>
        </div>
        <Tabelle titel="Mitglieder" spalten={spalten} zeilen={daten.mitglieder} zeilenId={(m) => m.id} leerSatz="Noch niemand im Team." />
      </section>
      <PersonPanel m={daten.mitglieder.find((x) => x.id === offen)} daten={daten} darfAendern={darfAendern} beiSchliessen={() => setOffen(null)} />
      <OffeneEinladungen einladungen={daten.einladungen} darfAendern={darfAendern} />
    </>
  );
}
