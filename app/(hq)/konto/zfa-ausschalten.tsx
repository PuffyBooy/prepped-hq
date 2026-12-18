"use client";

import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";

/** 2FA ausschalten: nur mit Passwort. Bei „2FA Pflicht für alle“ gibt es den Knopf nicht (siehe zfa-bereich.tsx). */
export function ZfaAusschalten({ beiFertig }: { beiFertig: () => void }) {
  const id = useId();
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function ausschalten(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await authClient.twoFactor.disable({ password: passwort });
    setLaedt(false);
    if (antwort.error) {
      setFehler(antwort.error.code === "INVALID_PASSWORD" ? "Das Passwort stimmt nicht." : "Das hat nicht geklappt.");
      return;
    }
    setPasswort("");
    beiFertig();
  }

  return (
    <form onSubmit={ausschalten} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
        <div className="feld" style={{ flex: "1 1 220px", maxWidth: 320 }}>
          <label htmlFor={`${id}-aus`}>Zum Ausschalten: dein Passwort</label>
          <input id={`${id}-aus`} className="eing" type="password" autoComplete="current-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
        </div>
        <button type="submit" className="kn" disabled={laedt || !passwort}>
          2FA ausschalten
        </button>
      </div>
    </form>
  );
}
