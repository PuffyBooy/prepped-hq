"use client";

import { Avatar } from "@/components/avatar";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { fristText, istUeberfaellig, PRIO_NAME, preNummer, STATUS_NAME } from "@/lib/aufgaben-regeln";

/** Die Zeile mit Nummer, Zuständig, Frist, Priorität (nur „Hoch“ rot), Kommentaren und Unteraufgaben – für Karte und Liste */
export function KartenInfo({ a, heute, mitStatus = false }: { a: AufgabeKarte; heute: string; mitStatus?: boolean }) {
  const ueber = istUeberfaellig(a, heute);
  return (
    <span className="karte-zeile">
      <span>{preNummer(a.nummer)}</span>
      {mitStatus ? <span>{STATUS_NAME[a.status]}</span> : null}
      {a.zustaendigName ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Avatar name={a.zustaendigName} farbe={a.zustaendigFarbe ?? "#e9e9e1"} groesse={18} />
          {a.zustaendigName.split(" ")[0]}
        </span>
      ) : (
        <span>niemand zuständig</span>
      )}
      <span className="frist" data-ueber={ueber}>{fristText(a.frist, heute, a.status !== "erledigt")}</span>
      {a.prio === "hoch" && a.status !== "erledigt" ? <span className="prio-hoch">{PRIO_NAME.hoch}</span> : null}
      {a.projektName ? <span>{a.projektName}</span> : null}
      {a.kommentare > 0 ? <span>{a.kommentare} {a.kommentare === 1 ? "Kommentar" : "Kommentare"}</span> : null}
      {a.unterGesamt > 0 ? <span>{a.unterFertig} von {a.unterGesamt} Unteraufgaben</span> : null}
    </span>
  );
}

export function Karte({
  a, heute, gewaehlt, gegriffen, zieht, beiOeffnen, beiTaste, beiZiehStart, beiZiehEnde,
}: {
  a: AufgabeKarte; heute: string; gewaehlt: boolean; gegriffen: boolean; zieht: boolean;
  beiOeffnen: () => void; beiTaste: (e: React.KeyboardEvent) => void;
  beiZiehStart: (e: React.DragEvent) => void; beiZiehEnde: () => void;
}) {
  return (
    <button
      type="button"
      className="karte"
      draggable
      data-karte={a.id}
      data-gewaehlt={gewaehlt}
      data-gegriffen={gegriffen}
      data-zieht={zieht}
      aria-pressed={gegriffen}
      aria-description={`${preNummer(a.nummer)}, ${a.titel}, ${STATUS_NAME[a.status]}${a.neu ? ", neu für dich" : ""}${gegriffen ? ", gegriffen. Pfeil links oder rechts verschiebt, Leertaste setzt ab, Escape bricht ab." : ""}`}
      onClick={beiOeffnen}
      onKeyDown={beiTaste}
      onDragStart={beiZiehStart}
      onDragEnd={beiZiehEnde}
    >
      <span className="karte-titel">{a.neu ? <span className="neu-marke">neu</span> : null} {a.titel}</span>
      <KartenInfo a={a} heute={heute} />
    </button>
  );
}
