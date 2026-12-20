/** Kleiner Verlauf als Linie (nur Zahlen, kein Raster). `aria-label` beschreibt den Verlauf für Screenreader. */
export function Linie({ werte, label, hoehe = 28 }: { werte: number[]; label: string; hoehe?: number }) {
  if (werte.length < 2) return null;
  const max = Math.max(...werte, 1);
  const min = Math.min(...werte, 0);
  const spanne = max - min || 1;
  const punkte = werte.map((w, i) => `${((i / (werte.length - 1)) * 100).toFixed(1)},${(hoehe - 2 - ((w - min) / spanne) * (hoehe - 4)).toFixed(1)}`).join(" ");
  return (
    <svg className="linie" width="100%" height={hoehe} viewBox={`0 0 100 ${hoehe}`} preserveAspectRatio="none" role="img" aria-label={label}>
      <polyline points={punkte} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
