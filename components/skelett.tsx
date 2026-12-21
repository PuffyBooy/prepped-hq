/** Graue Platzhalterzeilen für `loading.tsx`. Für Screenreader steht nur „Lädt …“ da, die Balken sind versteckt. */
export function SkelettZeilen({ anzahl = 5 }: { anzahl?: number }) {
  const breiten = ["92%", "78%", "86%", "64%", "74%", "82%", "58%"];
  return (
    <div className="skelett-zeilen" aria-hidden="true">
      {Array.from({ length: anzahl }, (_, i) => (
        <span key={i} className="skelett" style={{ width: breiten[i % breiten.length] }} />
      ))}
    </div>
  );
}

/** Ganze Seite im Ladezustand: Überschrift-Platzhalter plus eine oder mehrere Flächen mit Zeilen */
export function SkelettSeite({ flaechen = 1, zeilen = 5 }: { flaechen?: number; zeilen?: number }) {
  return (
    <div className="skelett-seite" role="status" aria-live="polite" aria-busy="true">
      <span className="nur-screenreader">Lädt …</span>
      <div className="skelett-kopf" aria-hidden="true">
        <span className="skelett" style={{ width: 220, height: 22 }} />
        <span className="skelett" style={{ width: 340, maxWidth: "80%" }} />
      </div>
      {Array.from({ length: flaechen }, (_, i) => (
        <div key={i} className="flaeche">
          <SkelettZeilen anzahl={zeilen} />
        </div>
      ))}
    </div>
  );
}
