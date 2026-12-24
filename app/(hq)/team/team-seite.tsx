"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Tabs } from "@/components/tabs";
import type { TeamDaten } from "./daten";
import { EinladenDialog } from "./einladen-dialog";
import { MitgliederTab } from "./tab-mitglieder";
import { ProtokollTab } from "./tab-protokoll";
import { RechteTab } from "./tab-rechte";
import { SitzungenTab } from "./tab-sitzungen";
import { ZugaengeTab } from "./tab-zugaenge";

/** Der Platz für die Haupt-Aktion in der Kopfzeile (components/kopfzeile.tsx, id „kopf-aktion“) */
function useKopfplatz(): HTMLElement | null {
  return useSyncExternalStore(
    () => () => {},
    () => document.getElementById("kopf-aktion"),
    () => null,
  );
}

const TABS = [
  { id: "team", name: "Team" },
  { id: "zugaenge", name: "Zugänge" },
  { id: "rechte", name: "Rechte" },
  { id: "sitzungen", name: "Sitzungen" },
  { id: "protokoll", name: "Protokoll" },
];

/**
 * Team & Zugänge: höchstens 5 Tabs (Allgemein steht im Tab „Rechte“, docs/SEITEN.md). Die EINE Haupt-Aktion
 * „+ Einladen“ (Limetten-Knopf) sitzt rechts in der Kopfzeile (Regel 1 aus entwurf/UEBERSICHT.md); sie wird dorthin
 * „teleportiert“, weil die Kopfzeile im Seitenrahmen liegt. `darfAendern` blendet Knöpfe nur aus; die
 * Server-Actions prüfen das Recht trotzdem selbst.
 */
export function TeamSeite({ daten, darfAendern, startTab }: { daten: TeamDaten; darfAendern: boolean; startTab?: string }) {
  const [tab, setTab] = useState(TABS.some((t) => t.id === startTab) ? (startTab as string) : "team");
  const [einladen, setEinladen] = useState(false);
  const kopfplatz = useKopfplatz();

  return (
    <>
      {darfAendern && kopfplatz
        ? createPortal(
            <button type="button" className="kn voll" onClick={() => setEinladen(true)}>
              + Person hinzufügen
            </button>,
            kopfplatz,
          )
        : null}
      {darfAendern ? null : (
        <p className="nb" style={{ margin: 0, padding: "0 24px 8px" }}>
          Du kannst hier nur lesen.
        </p>
      )}
      <Tabs tabs={TABS} aktiv={tab} beiWechsel={setTab} label="Team und Zugänge" />
      <div className="inhalt" role="tabpanel" id={`tabpanel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "team" ? <MitgliederTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "zugaenge" ? <ZugaengeTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "rechte" ? <RechteTab daten={daten} /> : null}
        {tab === "sitzungen" ? <SitzungenTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "protokoll" ? <ProtokollTab daten={daten} /> : null}
      </div>
      {darfAendern ? <EinladenDialog offen={einladen} beiSchliessen={() => setEinladen(false)} rollen={daten.rollen} bereiche={daten.bereiche} istOwner={daten.istOwner} mailMoeglich={daten.mailMoeglich} githubMoeglich={daten.githubMoeglich} vorlagen={daten.vorlagen} /> : null}
    </>
  );
}
