/** Der Rumpf der Token-Endpunkte: application/x-www-form-urlencoded (so verlangt es OAuth), zur Not auch JSON */
export async function formularLesen(anfrage: Request): Promise<Record<string, string | undefined> | null> {
  const text = await anfrage.text();
  if (text.length > 20_000) return null;
  const art = anfrage.headers.get("content-type") ?? "";
  const ergebnis: Record<string, string | undefined> = {};
  if (art.includes("application/json")) {
    try {
      const x: unknown = JSON.parse(text);
      if (typeof x !== "object" || x === null || Array.isArray(x)) return null;
      for (const [k, v] of Object.entries(x)) if (typeof v === "string") ergebnis[k] = v;
    } catch {
      return null;
    }
    return ergebnis;
  }
  for (const [k, v] of new URLSearchParams(text)) ergebnis[k] ??= v;
  return ergebnis;
}
