"use client";

import { useState } from "react";
import { Tabs } from "@/components/tabs";
import type { TeamDaten } from "./daten";
import { EinladenDialog } from "./einladen-dialog";
import { MitgliederTab } from "./tab-mitglieder";
import { ProtokollTab } from "./tab-protokoll";
import { RechteTab } from "./tab-rechte";
import { SitzungenTab } from "./tab-sitzungen";
import { ZugaengeTab } from "./tab-zugaenge";

const TABS = [
  { id: "team", name: "Team" },
  { id: "zugaenge", name: "Zugänge" },
  { id: "rechte", name: "Rechte" },
  { id: "sitzungen", name: "Sitzungen" },
  { id: "protokoll", name: "Protokoll" },
];

/**
 * Team & Zugänge: höchstens 5 Tabs (Allgemein steht im Tab „Rechte“, docs/SEITEN.md), die EINE Haupt-Aktion
 * „+ Einladen“ (Limetten-Knopf) oben auf der Seite. `darfAendern` blendet Knöpfe nur aus; die Server-Actions
 * prüfen das Recht trotzdem selbst.
 */
export function TeamSeite({ daten, darfAendern, startTab }: { daten: TeamDaten; darfAendern: boolean; startTab?: string }) {
  const [tab, setTab] = useState(TABS.some((t) => t.id === startTab) ? (startTab as string) : "team");
  const [einladen, setEinladen] = useState(false);

  return (
    <>
      <div className="seitenaktion">
        {darfAendern ? (
          <button type="button" className="kn voll" onClick={() => setEinladen(true)}>
            + Einladen
          </button>
        ) : (
          <span className="nb">Du kannst hier nur lesen.</span>
        )}
      </div>
      <Tabs tabs={TABS} aktiv={tab} beiWechsel={setTab} label="Team und Zugänge" />
      <div className="inhalt" role="tabpanel" id={`tabpanel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "team" ? <MitgliederTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "zugaenge" ? <ZugaengeTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "rechte" ? <RechteTab daten={daten} /> : null}
        {tab === "sitzungen" ? <SitzungenTab daten={daten} darfAendern={darfAendern} /> : null}
        {tab === "protokoll" ? <ProtokollTab daten={daten} /> : null}
      </div>
      {darfAendern ? <EinladenDialog offen={einladen} beiSchliessen={() => setEinladen(false)} rollen={daten.rollen} bereiche={daten.bereiche} istOwner={daten.istOwner} /> : null}
    </>
  );
}
