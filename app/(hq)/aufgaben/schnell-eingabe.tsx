"use client";

import { useState } from "react";
import { zeileAnlegenAktion } from "./aktionen";

/**
 * Eingabezeile „Neue Aufgabe anlegen“ (docs/SEITEN.md): „Reel schneiden @Mia #matura-2027 bis Freitag“. Der Server liest
 * Person, Projekt und Datum selbst heraus. Ist gerade ein Projekt offen, gehört die neue Aufgabe dorthin.
 */
export function SchnellEingabe({ projektId, beiAngelegt }: { projektId: string | null; beiAngelegt: (id: string, nummer: number) => void }) {
  const [text, setText] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || laeuft) return;
    setLaeuft(true);
    const a = await zeileAnlegenAktion({ text, projektId });
    setLaeuft(false);
    if (!a.ok) return setFehler(a.fehler);
    setText("");
    setFehler(null);
    beiAngelegt(a.id, a.nummer);
  }

  return (
    <form className="aufg-schnell" onSubmit={anlegen} noValidate>
      <label className="nur-screenreader" htmlFor="aufg-neu">Neue Aufgabe anlegen</label>
      <input id="aufg-neu" className="eing" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="Neue Aufgabe anlegen …  z. B. Reel schneiden @Mia #matura-2027 bis Freitag" autoComplete="off" />
      <button type="submit" className="kn voll" disabled={laeuft || !text.trim()}>Anlegen</button>
      {fehler ? <div role="alert" className="meldung fehler-meldung" style={{ flexBasis: "100%" }}>{fehler}</div> : null}
    </form>
  );
}
