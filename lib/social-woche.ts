/** Tag „2026-12-14“ plus/minus Tage (reine Kalenderrechnung, ohne Zeitzone), für den Wochenplan */
export function addTage(tag: string, tage: number): string {
  const [j, m, t] = tag.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(j, m - 1, t + tage)).toISOString().slice(0, 10);
}
