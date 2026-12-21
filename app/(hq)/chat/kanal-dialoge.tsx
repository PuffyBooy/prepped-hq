"use client";

import { useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Ladeknopf } from "@/components/ladeknopf";
import { kanalAnlegenAktion } from "./aktionen";

/** „+ Kanal“: Name und Sichtbarkeit (Öffentlich = alle außer Externe können beitreten; Privat = nur Eingeladene) */
export function KanalAnlegenDialog({ offen, beiSchliessen, beiAngelegt }: { offen: boolean; beiSchliessen: () => void; beiAngelegt: (id: string) => void }) {
  const id = useId();
  const [name, setName] = useState("");
  const [beschreibung, setBeschreibung] = useState("");
  const [privat, setPrivat] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    if (laedt) return;
    setFehler(null);
    setLaedt(true);
    const a = await kanalAnlegenAktion({ name, beschreibung, privat }).finally(() => setLaedt(false));
    if (!a.ok) return setFehler(a.fehler);
    setName("");
    setBeschreibung("");
    setPrivat(false);
    beiSchliessen();
    beiAngelegt(a.id);
  }

  return (
    <Dialog offen={offen} beiSchliessen={beiSchliessen} titel="Neuer Kanal" fuss={<>
      <button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button>
      <Ladeknopf type="submit" form={`${id}-form`} className="kn voll" laedt={laedt} ladetext="Legt an …">Kanal anlegen</Ladeknopf>
    </>}>
      <form id={`${id}-form`} onSubmit={anlegen} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
        <div className="feld">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} className="eing" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. grafik-projekt" maxLength={80} data-autofokus />
          <span className="hinweis">Kleinbuchstaben, Ziffern und Bindestriche. Leerzeichen werden zu Bindestrichen.</span>
        </div>
        <div className="feld">
          <label htmlFor={`${id}-bes`}>Worum geht es? (optional)</label>
          <input id={`${id}-bes`} className="eing" value={beschreibung} onChange={(e) => setBeschreibung(e.target.value)} maxLength={200} />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="zt">Wer darf rein?</legend>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 6 }}>
            <input type="radio" name={`${id}-sicht`} checked={!privat} onChange={() => setPrivat(false)} />
            <span><strong>Öffentlich</strong><br /><span className="nb">Alle im Team (ohne Externe) finden und betreten den Kanal.</span></span>
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 8 }}>
            <input type="radio" name={`${id}-sicht`} checked={privat} onChange={() => setPrivat(true)} />
            <span><strong>Privat</strong><br /><span className="nb">Nur wer eingeladen wird. Andere sehen ihn nicht, auch nicht per Link.</span></span>
          </label>
        </fieldset>
      </form>
    </Dialog>
  );
}
