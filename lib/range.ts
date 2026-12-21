/** „Range: bytes=von-bis“ lesen. null = ganze Datei, „ungueltig“ = außerhalb der Datei (416). Nur ein Bereich, keine Mehrfach-Bereiche. */
export function rangeLesen(kopfzeile: string | null, groesse: number): { von: number; bis: number } | null | "ungueltig" {
  if (!kopfzeile) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(kopfzeile.trim());
  if (!m || (m[1] === "" && m[2] === "") || groesse <= 0) return null;
  let von: number, bis: number;
  if (m[1] === "") { const n = Number(m[2]); von = Math.max(0, groesse - n); bis = groesse - 1; }
  else { von = Number(m[1]); bis = m[2] === "" ? groesse - 1 : Math.min(Number(m[2]), groesse - 1); }
  if (von > bis || von >= groesse) return "ungueltig";
  return { von, bis };
}
