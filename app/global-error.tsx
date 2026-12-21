"use client";

/** Letzte Auffangstelle, wenn sogar das Grundgerüst scheitert. Nur schlichtes HTML, ohne Stylesheet-Abhängigkeit. */
export default function GlobalFehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="de-AT">
      <body style={{ font: "14px system-ui, sans-serif", background: "#f2f2ec", color: "#111", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <main role="alert" style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 20 }}>Das hat gerade nicht geklappt</h1>
          <p>Prepped HQ konnte nicht geladen werden. Bitte versuche es gleich noch einmal.</p>
          {error.digest ? <p style={{ color: "#555", fontSize: 12 }}>Nummer zum Nachschauen: {error.digest}</p> : null}
          <button type="button" onClick={() => reset()} style={{ background: "#c6f432", color: "#111", border: 0, borderRadius: 6, padding: "9px 16px", font: "600 13px system-ui", cursor: "pointer" }}>
            Noch einmal versuchen
          </button>
        </main>
      </body>
    </html>
  );
}
