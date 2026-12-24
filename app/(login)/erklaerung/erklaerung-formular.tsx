"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { erklaerungZustimmenAktion } from "./aktion";

/** Ein Häkchen „Ich stimme der Mitarbeitererklärung zu“ (das Wort ist der Link zum vollen Text) und „Weiter“ */
export function ErklaerungFormular({ weiter: ziel }: { weiter?: string }) {
  const id = useId();
  const router = useRouter();
  const [haken, setHaken] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function absenden(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await erklaerungZustimmenAktion({ zugestimmt: haken });
    if (!antwort.ok) {
      setLaedt(false);
      setFehler(antwort.fehler);
      return;
    }
    router.push(ziel ?? "/");
    router.refresh();
  }

  return (
    <form onSubmit={absenden} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 className="nur-screenreader">Mitarbeitererklärung</h1>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <input id={`${id}-haken`} type="checkbox" checked={haken} onChange={(e) => setHaken(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16 }} />
        <label htmlFor={`${id}-haken`}>
          Ich stimme der{" "}
          <Link href="/erklaerung/text" className="linkknopf" style={{ display: "inline", textDecoration: "underline" }}>
            Mitarbeitererklärung
          </Link>{" "}
          zu.
        </label>
      </div>
      <button type="submit" className="kn voll gross" disabled={!haken || laedt} aria-busy={laedt}>
        Weiter
      </button>
    </form>
  );
}
