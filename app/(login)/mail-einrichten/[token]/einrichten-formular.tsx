"use client";

import { useId, useState } from "react";
import { MIN_PASSWORT } from "@/lib/team-schemas";
import { STAERKE_TEXT, passwortStaerke } from "@/lib/passwort-staerke";
import { passwortSetzenAktion } from "./aktion";

export function EinrichtenFormular({ token, adresse }: { token: string; adresse: string }) {
  const id = useId();
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [fertig, setFertig] = useState(false);
  const [laedt, setLaedt] = useState(false);
  const staerke = passwortStaerke(passwort);
  const farbe = staerke <= 1 ? "schwach" : staerke === 2 ? "mittel" : "gut";

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    if (passwort.length < MIN_PASSWORT) {
      setFehler(`Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`);
      return;
    }
    setLaedt(true);
    const a = await passwortSetzenAktion({ token, passwort });
    setLaedt(false);
    if (!a.ok) { setFehler(a.fehler); return; }
    setPasswort("");
    setFertig(true);
  }

  if (fertig) {
    return (
      <div className="feld" style={{ gap: 8 }}>
        <h1>Passwort gesetzt</h1>
        <p className="untertitel">Jetzt kannst du {adresse} in Spark oder Apple Mail einrichten: Server mail.prepped.at, Eingang IMAP Port 993, Ausgang SMTP Port 465, Benutzername ist die ganze Adresse.</p>
      </div>
    );
  }
  return (
    <form onSubmit={speichern} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 4 }}>
        <h1>Passwort für {adresse}</h1>
        <p className="untertitel">Wähle ein Passwort mit mindestens {MIN_PASSWORT} Zeichen. Es steht nirgends im HQ.</p>
      </div>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <div className="feld">
        <label htmlFor={`${id}-pw`}>Passwort</label>
        <input id={`${id}-pw`} className="eing gross" type="password" autoComplete="new-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} aria-describedby={`${id}-staerke`} />
        <div className="staerke" aria-hidden="true">
          {[1, 2, 3, 4].map((i) => <span key={i} data-an={i <= staerke ? farbe : undefined} />)}
        </div>
        <span id={`${id}-staerke`} className="hinweis">{STAERKE_TEXT[staerke]}</span>
      </div>
      <button type="submit" className="kn voll gross" disabled={laedt}>Passwort speichern</button>
    </form>
  );
}
