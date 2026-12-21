"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Wenn beim Anzeigen einer Seite etwas schiefgeht (z. B. Datenbank kurz weg). Statt der weißen Standardseite von Next
 * gibt es einen Satz, einen Knopf zum Wiederholen und die Nummer zum Nachschauen im Server-Log.
 * Der Seitenrahmen (Menü) liegt in jeder Seite selbst und fehlt hier; darum führt ein Link zurück zur Startseite.
 */
export default function Fehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="inhalt" className="fehlerseite" role="alert">
      <h1>Das hat gerade nicht geklappt</h1>
      <p>Die Seite konnte nicht geladen werden. Meist hilft es, es noch einmal zu versuchen.</p>
      {error.digest ? <p className="nb">Nummer zum Nachschauen: {error.digest}</p> : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button type="button" className="kn voll" onClick={() => reset()}>
          Noch einmal versuchen
        </button>
        <Link href="/" className="kn">
          Zur Startseite
        </Link>
      </div>
    </main>
  );
}
