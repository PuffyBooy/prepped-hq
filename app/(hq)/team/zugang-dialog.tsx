"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { zugangGebenAktion } from "./aktionen-rechte";

/** „+ Zugang geben“: trägt in die Liste ein, wer wo Zugang hat (ohne Passwörter) */
export function ZugangDialog({ offen, beiSchliessen, personen }: { offen: boolean; beiSchliessen: () => void; personen: { id: string; name: string }[] }) {
  const router = useRouter();
  const id = useId();
  const [dienst, setDienst] = useState("");
  const [kontoId, setKontoId] = useState(personen[0]?.id ?? "");
  const [stufe, setStufe] = useState("Lesen");
  const [verwaltet, setVerwaltet] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);

  async function geben(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    const a = await zugangGebenAktion({ dienst, kontoId, rolleDort: stufe, verwaltetIn: verwaltet || undefined });
    if (!a.ok) {
      setFehler(a.fehler);
      return;
    }
    setDienst("");
    setVerwaltet("");
    beiSchliessen();
    router.refresh();
  }

  return (
    <Dialog
      offen={offen}
      beiSchliessen={beiSchliessen}
      titel="Zugang geben"
      fuss={
        <>
          <button type="button" className="kn" onClick={beiSchliessen}>
            Abbrechen
          </button>
          <button type="submit" form={`${id}-form`} className="kn voll">
            Eintragen
          </button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={geben} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {fehler ? (
          <div role="alert" className="meldung fehler-meldung">
            {fehler}
          </div>
        ) : null}
        <div className="feld">
          <label htmlFor={`${id}-dienst`}>Dienst</label>
          <input id={`${id}-dienst`} className="eing" placeholder="z. B. Buffer" value={dienst} onChange={(e) => setDienst(e.target.value)} />
        </div>
        <div className="feld">
          <label htmlFor={`${id}-person`}>Person</label>
          <select id={`${id}-person`} className="eing" value={kontoId} onChange={(e) => setKontoId(e.target.value)}>
            {personen.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="feld">
          <label htmlFor={`${id}-stufe`}>Stufe im Dienst</label>
          <select id={`${id}-stufe`} className="eing" value={stufe} onChange={(e) => setStufe(e.target.value)}>
            <option>Admin</option>
            <option>Bearbeiten</option>
            <option>Lesen</option>
          </select>
        </div>
        <div className="feld">
          <label htmlFor={`${id}-wo`}>Wo man ihn entzieht (optional)</label>
          <input id={`${id}-wo`} className="eing" placeholder="z. B. Buffer › Team › Mitglied entfernen" value={verwaltet} onChange={(e) => setVerwaltet(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
