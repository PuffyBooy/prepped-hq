"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { SucheFilter } from "@/components/suche-filter";
import { Tabelle, type Spalte } from "@/components/tabelle";
import { datumKurz } from "@/lib/datum";
import { zugangEntziehenAktion, zugangGeprueftAktion } from "./aktionen-rechte";
import type { TeamDaten } from "./daten";
import { ZugangDialog } from "./zugang-dialog";

type Zugang = TeamDaten["zugaenge"][number];

/**
 * Zugänge: nur eine LISTE, wer wo Zugang hat (Dienst, Person, Stufe, Besitzer:in, geprüft am).
 * Keine Passwörter fremder Dienste: die gehören in den Passwort-Manager (CLAUDE.md).
 */
export function ZugaengeTab({ daten, darfAendern }: { daten: TeamDaten; darfAendern: boolean }) {
  const router = useRouter();
  const id = useId();
  const [suche, setSuche] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [offen, setOffen] = useState(false);

  const treffer = daten.zugaenge.filter((z) => `${z.dienst} ${z.kontoName} ${z.beschreibung ?? ""}`.toLowerCase().includes(suche.trim().toLowerCase()));

  async function tun(arbeit: () => Promise<{ ok: boolean; fehler?: string }>) {
    setFehler(null);
    const a = await arbeit();
    if (!a.ok) setFehler(a.fehler ?? "Das hat nicht geklappt.");
    router.refresh();
  }

  const spalten: Spalte<Zugang>[] = [
    {
      id: "dienst",
      titel: "Dienst",
      zelle: (z) => (
        <span style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ fontWeight: 600 }}>{z.dienst}</strong>
          {z.beschreibung ? <span className="nb">{z.beschreibung}</span> : null}
        </span>
      ),
    },
    { id: "person", titel: "Person", zelle: (z) => z.kontoName },
    { id: "stufe", titel: "Stufe", zelle: (z) => z.rolleDort },
    { id: "besitz", titel: "Besitzer:in", zelle: (z) => z.besitzerName ?? "–" },
    { id: "bis", titel: "Bis", zelle: (z) => (z.bis ? datumKurz(z.bis) : "unbefristet") },
    { id: "geprueft", titel: "Geprüft", zelle: (z) => <span className="nb">{datumKurz(z.geprueftAm)}</span> },
    {
      id: "aktion",
      titel: "Aktion",
      zelle: (z) =>
        darfAendern ? (
          <span style={{ display: "inline-flex", gap: 6 }}>
            <button type="button" className="kn" onClick={() => tun(() => zugangGeprueftAktion({ id: z.id }))} aria-label={`Zugang ${z.dienst} für ${z.kontoName} als geprüft markieren`}>
              Geprüft
            </button>
            <button type="button" className="kn" onClick={() => tun(() => zugangEntziehenAktion({ id: z.id }))} aria-label={`Zugang ${z.dienst} für ${z.kontoName} entziehen`}>
              Entziehen
            </button>
          </span>
        ) : null,
    },
  ];

  const geben = darfAendern ? (
    <button type="button" className="kn" onClick={() => setOffen(true)}>
      + Zugang geben
    </button>
  ) : undefined;

  return (
    <>
      <div className="meldung">
        Passwörter gehören in einen Passwort-Manager, z. B. Bitwarden. Hier steht nur, wer Zugang hat. „Entziehen“ nimmt den Eintrag aus dieser Liste; im Dienst selbst muss man den Zugang ebenfalls entfernen.
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <section className="flaeche" aria-labelledby={`${id}-t`}>
        <div className="abschnitt-kopf">
          <h2 id={`${id}-t`}>Zugänge ({daten.zugaenge.length})</h2>
          {daten.zugaenge.length > 0 ? geben : null}
        </div>
        <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--ln)" }}>
          <SucheFilter wert={suche} beiAenderung={setSuche} platzhalter="Dienst oder Person suchen" />
        </div>
        <Tabelle
          titel="Zugänge"
          spalten={spalten}
          zeilen={treffer}
          zeilenId={(z) => z.id}
          leerSatz={daten.zugaenge.length === 0 ? "Noch keine Zugänge eingetragen." : "Kein Zugang passt zur Suche."}
          leerAktion={daten.zugaenge.length === 0 ? geben : undefined}
        />
      </section>
      {darfAendern ? <ZugangDialog offen={offen} beiSchliessen={() => setOffen(false)} personen={daten.mitglieder.map((m) => ({ id: m.id, name: m.name }))} /> : null}
    </>
  );
}
