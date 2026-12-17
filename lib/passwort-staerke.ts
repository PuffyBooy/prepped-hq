/**
 * Einfache Stärke-Anzeige für das Passwort-Feld (0 bis 4 Balken, wie im Entwurf Login.dc.html).
 * Nur ein Hinweis für die Person; entschieden wird allein durch die Mindestlänge (lib/team-schemas.ts, 12 Zeichen).
 */
export function passwortStaerke(passwort: string): 0 | 1 | 2 | 3 | 4 {
  if (!passwort) return 0;
  let punkte = 0;
  if (passwort.length >= 8) punkte++;
  if (passwort.length >= 12) punkte++;
  if (/[A-Z]/.test(passwort) && /[a-z]/.test(passwort)) punkte++;
  if (/[0-9]/.test(passwort) || /[^A-Za-z0-9]/.test(passwort)) punkte++;
  if (passwort.length < 8) punkte = Math.min(punkte, 1) || 1;
  return Math.min(punkte, 4) as 0 | 1 | 2 | 3 | 4;
}

export const STAERKE_TEXT = [
  "Mindestens 12 Zeichen.",
  "Schwach: noch zu kurz oder zu einfach.",
  "Geht so: länger oder mit Zahlen wird es stärker.",
  "Gut.",
  "Stark.",
] as const;
