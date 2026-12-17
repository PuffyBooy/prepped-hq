/** Kürzel aus dem Namen: „Mia Berger“ → „MB“. */
export function kuerzel(name: string): string {
  const teile = name.trim().split(/\s+/).filter(Boolean);
  if (teile.length === 0) return "?";
  const erste = teile[0]?.[0] ?? "";
  const letzte = teile.length > 1 ? (teile[teile.length - 1]?.[0] ?? "") : (teile[0]?.[1] ?? "");
  return (erste + letzte).toUpperCase();
}

/** Avatar mit Kürzel. Die Farbe kommt aus dem Konto (Text darauf immer #111, siehe CSS). */
export function Avatar({ name, farbe, groesse = 26 }: { name: string; farbe: string; groesse?: number }) {
  return (
    <span
      className="av"
      role="img"
      aria-label={name}
      style={{ width: groesse, height: groesse, background: farbe, fontSize: Math.max(9, Math.round(groesse * 0.42)) }}
    >
      {kuerzel(name)}
    </span>
  );
}
