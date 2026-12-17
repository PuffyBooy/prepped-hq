"use client";

import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { deutsch } from "./anmelde-text";

/** Schritt 2 der Anmeldung (nur mit 2FA): Code aus der App oder Ersatzcode, „Diesem Gerät 30 Tage vertrauen“ */
export function CodeSchritt({ beiFertig, beiZurueck }: { beiFertig: () => void; beiZurueck: () => void }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [ersatz, setErsatz] = useState(false);
  const [vertrauen, setVertrauen] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function pruefen(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    const eingabe = code.trim();
    if (!eingabe) {
      setFehler(ersatz ? "Bitte gib einen Ersatzcode ein." : "Bitte gib den 6-stelligen Code ein.");
      return;
    }
    setLaedt(true);
    const antwort = ersatz
      ? await authClient.twoFactor.verifyBackupCode({ code: eingabe, trustDevice: vertrauen })
      : await authClient.twoFactor.verifyTotp({ code: eingabe, trustDevice: vertrauen });
    setLaedt(false);
    if (antwort.error) {
      setFehler(deutsch(antwort.error, "Der Code passt nicht."));
      return;
    }
    beiFertig();
  }

  return (
    <form onSubmit={pruefen} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 4 }}>
        <span className="zt">Schritt 2 von 2</span>
        <h1>Bestätigen</h1>
        <p className="untertitel">
          {ersatz ? "Gib einen deiner Ersatzcodes ein. Jeder Code funktioniert nur einmal." : "Gib den 6-stelligen Code aus deiner Authenticator-App ein."}
        </p>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <div className="feld">
        <label htmlFor={`${id}-code`}>{ersatz ? "Ersatzcode" : "Code aus der App"}</label>
        <input
          id={`${id}-code`}
          className="eing codefeld"
          inputMode={ersatz ? "text" : "numeric"}
          autoComplete="one-time-code"
          maxLength={ersatz ? 20 : 6}
          placeholder={ersatz ? "ABCDE-FGHIJ" : "000000"}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
        <input type="checkbox" checked={vertrauen} onChange={(e) => setVertrauen(e.target.checked)} style={{ width: 16, height: 16, accentColor: "#111" }} />
        Diesem Gerät 30 Tage vertrauen
      </label>
      <button type="submit" className="kn voll gross" disabled={laedt}>
        Bestätigen
      </button>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <button type="button" className="linkknopf" onClick={() => { setErsatz(!ersatz); setCode(""); setFehler(null); }}>
          {ersatz ? "Code aus der App verwenden" : "Ersatzcode verwenden"}
        </button>
        <button type="button" className="linkknopf" style={{ color: "var(--mu)" }} onClick={beiZurueck}>
          Zurück
        </button>
      </div>
    </form>
  );
}
