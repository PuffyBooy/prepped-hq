"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { STAERKE_TEXT, passwortStaerke } from "@/lib/passwort-staerke";
import { kontoAnlegen } from "./aktion";

/** Konto anlegen: Name, Passwort, Häkchen für die Datenschutzhinweise (docs/SEITEN.md, „Einladung“) */
export function EinladungFormular({ token, mail, rolle, einlader, tage, bis }: { token: string; mail: string; rolle: string; einlader: string; tage: number; bis: string | null }) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [passwort, setPasswort] = useState("");
  const [gelesen, setGelesen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const staerke = passwortStaerke(passwort);
  const farbe = staerke <= 1 ? "schwach" : staerke === 2 ? "mittel" : "gut";

  async function absenden(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await kontoAnlegen({ token, name, passwort, datenschutzGelesen: gelesen });
    setLaedt(false);
    if (!antwort.ok) {
      setFehler(antwort.fehler);
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <form onSubmit={absenden} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 6 }}>
        <span className="zt">Einladung</span>
        <h1 style={{ fontSize: 20, lineHeight: 1.25 }}>
          {einlader} lädt dich als {rolle} ins Prepped HQ ein
        </h1>
        <p className="untertitel">
          Für <strong style={{ color: "var(--tx)", fontWeight: 600 }}>{mail}</strong> · Link gilt noch {tage} {tage === 1 ? "Tag" : "Tage"}
          {bis ? ` · Zugang bis ${bis}` : ""}
        </p>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <div className="feld">
        <label htmlFor={`${id}-name`}>Name</label>
        <input id={`${id}-name`} className="eing gross" autoComplete="name" placeholder="Vor- und Nachname" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="feld">
        <label htmlFor={`${id}-pw`}>Passwort</label>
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
      <p className="hinweis" style={{ margin: 0, fontSize: 12, color: "var(--mu)" }}>
        Einen Passkey legst du nach der Anmeldung unter „Mein Konto“ an.
      </p>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer", lineHeight: 1.45 }}>
        <input type="checkbox" checked={gelesen} onChange={(e) => setGelesen(e.target.checked)} style={{ width: 16, height: 16, margin: "1px 0 0", accentColor: "#111" }} />
        <span>Ich habe die Datenschutzhinweise für das Team gelesen.</span>
      </label>
      <button type="submit" className="kn voll gross" disabled={laedt}>
        Konto anlegen
      </button>
      <Link href="/anmelden" className="linkknopf" style={{ color: "var(--mu)" }}>
        Ich habe schon ein Konto
      </Link>
    </form>
  );
}
