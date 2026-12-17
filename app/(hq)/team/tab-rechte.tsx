"use client";

import { Allgemein } from "./allgemein";
import type { TeamDaten } from "./daten";
import { RechteMatrix } from "./rechte-matrix";
import { RollenVorschau } from "./rollen-vorschau";

/** Rechte: Vorschau „So sieht das Menü für diese Rolle aus“, Matrix, Allgemein (so bleibt es bei 5 Tabs) */
export function RechteTab({ daten }: { daten: TeamDaten }) {
  // „Allgemein“ ändern darf, wer das Recht Team (voll) hat; die Server-Action prüft es noch einmal selbst
  return (
    <>
      <RollenVorschau daten={daten} />
      <RechteMatrix daten={daten} />
      <Allgemein daten={daten} darfAendern={daten.darfAllgemein} />
    </>
  );
}
