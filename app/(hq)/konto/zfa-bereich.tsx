"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ZfaAusschalten } from "./zfa-ausschalten";
import { ZfaEinrichten } from "./zfa-einrichten";

type Phase = "aus" | "codes" | "an";

/**
 * 2FA mit Authenticator-App (TOTP), freiwillig (Einrichten → Ersatzcodes einmalig zeigen → Ausschalten).
 * Ausschalten geht nicht, solange der Owner „2FA Pflicht für alle“ eingeschaltet hat.
 */
export function ZfaBereich({ aktiv, pflicht }: { aktiv: boolean; pflicht: boolean }) {
  const router = useRouter();
  const id = useId();
  const [phase, setPhase] = useState<Phase>(aktiv ? "an" : "aus");
  const [ersatzcodes, setErsatzcodes] = useState<string[]>([]);

  return (
    <section className="flaeche" aria-labelledby={`${id}-t`} style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <h2 id={`${id}-t`} style={{ font: "700 14px var(--schrift-titel), 'Inter Tight', sans-serif" }}>
          2FA mit Authenticator-App
        </h2>
        <p className="nb" style={{ margin: "4px 0 0" }}>
          {phase === "aus" ? "Freiwillig. Beim Anmelden kommt zum Passwort ein Code aus deiner App dazu." : "Eingeschaltet. Bei der Anmeldung fragen wir nach dem Code aus deiner App."}
        </p>
      </div>

      {phase === "aus" ? (
        <ZfaEinrichten
          beiFertig={(e) => {
            setErsatzcodes(e.ersatzcodes);
            setPhase("codes");
            router.refresh();
          }}
        />
      ) : null}

      {phase === "codes" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="meldung" role="status">
            2FA ist jetzt eingeschaltet. Speichere diese Ersatzcodes an einem sicheren Ort (z. B. im Passwort-Manager). Jeder Code funktioniert einmal, falls du dein Handy verlierst. Du siehst sie nur jetzt.
          </div>
          <ul aria-label="Ersatzcodes" style={{ columns: 2, maxWidth: 360, margin: 0, padding: 0, listStyle: "none", fontFamily: "ui-monospace, Menlo, monospace" }}>
            {ersatzcodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div>
            <button type="button" className="kn" onClick={() => { setErsatzcodes([]); setPhase("an"); }}>
              Ich habe sie gespeichert
            </button>
          </div>
        </div>
      ) : null}

      {phase === "an" ? (
        pflicht ? (
          <p className="nb" style={{ margin: 0 }}>
            Der Owner verlangt 2FA für alle. Ausschalten geht deshalb nicht.
          </p>
        ) : (
          <ZfaAusschalten
            beiFertig={() => {
              setPhase("aus");
              router.refresh();
            }}
          />
        )
      ) : null}
    </section>
  );
}
