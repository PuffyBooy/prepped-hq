"use client";

import QRCode from "qrcode";
import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";

export type EinrichtenErgebnis = { ersatzcodes: string[] };

/**
 * 2FA einrichten: Passwort bestätigen → QR-Code scannen → ersten Code eingeben. Erst mit dem richtigen Code ist
 * 2FA wirklich an (better-auth schaltet es beim ersten bestätigten Code ein, nicht schon beim QR-Code).
 */
export function ZfaEinrichten({ beiFertig }: { beiFertig: (e: EinrichtenErgebnis) => void }) {
  const id = useId();
  const [passwort, setPasswort] = useState("");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [geheimnis, setGeheimnis] = useState<string | null>(null);
  const [ersatzcodes, setErsatzcodes] = useState<string[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function starten(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await authClient.twoFactor.enable({ password: passwort, method: "totp" });
    setLaedt(false);
    const daten = antwort.data;
    if (antwort.error || !daten || daten.method !== "totp") {
      setFehler(antwort.error?.code === "INVALID_PASSWORD" ? "Das Passwort stimmt nicht." : "Das hat nicht geklappt. Bitte versuche es noch einmal.");
      return;
    }
    setQr(await QRCode.toDataURL(daten.totpURI, { margin: 1, width: 192 }));
    setGeheimnis(new URL(daten.totpURI).searchParams.get("secret"));
    setErsatzcodes(daten.backupCodes);
    setPasswort("");
  }

  async function bestaetigen(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await authClient.twoFactor.verifyTotp({ code: code.trim() });
    setLaedt(false);
    if (antwort.error) {
      setFehler("Dieser Code passt nicht. Nimm den aktuellen aus der App, er wechselt alle 30 Sekunden.");
      return;
    }
    beiFertig({ ersatzcodes });
  }

  const fehlerBox = fehler ? (
    <div role="alert" className="meldung fehler-meldung">
      {fehler}
    </div>
  ) : null;

  if (!qr) {
    return (
      <form onSubmit={starten} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {fehlerBox}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
          <div className="feld" style={{ flex: "1 1 220px", maxWidth: 320 }}>
            <label htmlFor={`${id}-pw`}>Dein Passwort</label>
            <input id={`${id}-pw`} className="eing" type="password" autoComplete="current-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
          </div>
          <button type="submit" className="kn" disabled={laedt || !passwort}>
            2FA einrichten
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={bestaetigen} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {fehlerBox}
      <p style={{ margin: 0 }}>1. Scanne den QR-Code mit deiner Authenticator-App (z. B. 2FAS, Google Authenticator, Authy).</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR-Code als Daten-URL, next/image bringt hier nichts */}
      <img src={qr} alt="QR-Code zum Einrichten der Authenticator-App" width={192} height={192} style={{ background: "#fff", borderRadius: 6 }} />
      {geheimnis ? (
        <p className="nb" style={{ margin: 0 }}>
          Geht das Scannen nicht? Gib diesen Schlüssel von Hand ein: <code>{geheimnis}</code>
        </p>
      ) : null}
      <div className="feld" style={{ maxWidth: 240 }}>
        <label htmlFor={`${id}-code`}>2. Gib den 6-stelligen Code aus der App ein</label>
        <input id={`${id}-code`} className="eing" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <div>
        <button type="submit" className="kn voll" disabled={laedt || code.trim().length !== 6}>
          Bestätigen und einschalten
        </button>
      </div>
    </form>
  );
}
