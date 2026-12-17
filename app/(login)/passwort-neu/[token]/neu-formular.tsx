"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { STAERKE_TEXT, passwortStaerke } from "@/lib/passwort-staerke";

const MIN = 12;

/** Neues Passwort festlegen (Link aus „Passwort vergessen“, 30 Minuten gültig). Beendet alle anderen Sitzungen. */
export function NeuFormular({ token }: { token: string }) {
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
    if (passwort.length < MIN) {
      setFehler(`Das Passwort braucht mindestens ${MIN} Zeichen.`);
      return;
    }
    setLaedt(true);
    const antwort = await authClient.resetPassword({ newPassword: passwort, token });
    setLaedt(false);
    if (antwort.error) {
      setFehler(
        antwort.error.code === "INVALID_TOKEN"
          ? "Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an."
          : "Das hat nicht geklappt. Bitte versuche es noch einmal oder fordere einen neuen Link an.",
      );
      return;
    }
    setFertig(true);
  }

  if (fertig) {
    return (
      <>
        <div className="feld" style={{ gap: 8 }}>
          <h1>Passwort geändert</h1>
          <p className="untertitel">Du kannst dich jetzt mit dem neuen Passwort anmelden. Alle anderen Geräte wurden abgemeldet.</p>
        </div>
        <Link href="/anmelden" className="kn voll gross">
          Zur Anmeldung
        </Link>
      </>
    );
  }

  return (
    <form onSubmit={speichern} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 4 }}>
        <h1>Neues Passwort</h1>
        <p className="untertitel">Wähle ein Passwort mit mindestens {MIN} Zeichen.</p>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}{" "}
          <Link href="/passwort-vergessen" className="linkknopf">
            Neuen Link anfordern
          </Link>
        </div>
      ) : null}
      <div className="feld">
        <label htmlFor={`${id}-pw`}>Neues Passwort</label>
        <input id={`${id}-pw`} className="eing gross" type="password" autoComplete="new-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} aria-describedby={`${id}-staerke`} />
        <div className="staerke" aria-hidden="true">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} data-an={i <= staerke ? farbe : undefined} />
          ))}
        </div>
        <span id={`${id}-staerke`} className="hinweis">
          {STAERKE_TEXT[staerke]}
        </span>
      </div>
      <button type="submit" className="kn voll gross" disabled={laedt}>
        Passwort speichern
      </button>
    </form>
  );
}
