import type { ReactNode } from "react";

/** Leerzustand: ein Satz + ein Knopf (Regel 8 aus entwurf/UEBERSICHT.md). */
export function Leerzustand({ satz, aktion }: { satz: string; aktion?: ReactNode }) {
  return (
    <div className="leer">
      <p>{satz}</p>
      {aktion}
    </div>
  );
}

/** Ladezustand für Listen. */
export function Ladezustand({ text = "Lädt …" }: { text?: string }) {
  return (
    <div className="laden" role="status" aria-live="polite">
      {text}
    </div>
  );
}

/** Fehlerzustand für Listen. */
export function Fehlerzustand({ text = "Das hat nicht geklappt. Bitte versuche es gleich noch einmal." }: { text?: string }) {
  return (
    <div className="fehler" role="alert">
      {text}
    </div>
  );
}
