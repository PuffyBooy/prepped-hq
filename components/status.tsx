export type StatusArt = "neutral" | "ok" | "aktiv" | "warnung" | "kritisch";

/** Status als kleiner Punkt + Wort (nie nur Farbe: das Wort trägt die Bedeutung). */
export function Status({ art = "neutral", children }: { art?: StatusArt; children: string }) {
  return (
    <span className="status" data-art={art}>
      {children}
    </span>
  );
}
