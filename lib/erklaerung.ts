/**
 * Mitarbeitererklärung (Wunsch von Alex, 24.12.2026): Wer im HQ mitarbeitet, stimmt einmal zu, dass die Mitarbeit
 * freiwillig und unbezahlt ist, kein Dienstverhältnis und keinen Anteil begründet und dass Prepped die Beiträge nutzen darf.
 * Ohne Zustimmung bleibt das HQ zu (lib/sitzung.ts). Ändert sich der Text, wird `ERKLAERUNG_FASSUNG` erhöht, und alle
 * stimmen einmal neu zu. Reine Logik ohne Datenbank, damit sie sich gut testen lässt.
 *
 * Kein Rechtsrat: Der Text ist ein Entwurf und sollte einmal von einer Rechtsanwältin oder einem Rechtsanwalt gelesen werden.
 */

export const ERKLAERUNG_FASSUNG = 1;

/** Gültig ab (Anzeige im Text) */
export const ERKLAERUNG_STAND = "24.12.2026";

export type ErklaerungAbschnitt = { titel: string; text: string };

export const ERKLAERUNG_ABSCHNITTE: ErklaerungAbschnitt[] = [
  {
    titel: "1. Freiwillig und unbezahlt",
    text: "Ich helfe freiwillig bei Prepped mit. Ich entscheide selbst, ob, wann und wie viel ich mache. Niemand schreibt mir Arbeitszeiten oder bestimmte Aufgaben vor, und ich kann jederzeit aufhören. Dafür bekomme ich kein Gehalt, kein Honorar und keine Provision. Das gilt für alles, was ich bisher für Prepped gemacht habe, und für alles, was ich künftig mache.",
  },
  {
    titel: "2. Kein Dienstverhältnis, keine Beteiligung",
    text: "Aus meiner Mitarbeit, der bisherigen wie der künftigen, entsteht kein Arbeits- oder Dienstverhältnis und kein Anspruch auf Bezahlung. Ich bekomme auch keinen Anteil an Prepped (keine Firmenanteile, keinen Gewinn, keine Optionen, kein Mitbestimmungsrecht). Das ändert sich nur, wenn Alex und ich etwas anderes extra schriftlich vereinbaren.",
  },
  {
    titel: "3. Rechte an meinen Beiträgen",
    text: "Was ich für Prepped erstelle (Code, Design, Texte, Videos, Bilder), darf Prepped dauerhaft, weltweit und ohne zusätzliche Vergütung nutzen, bearbeiten und veröffentlichen. Das gilt auch für Beiträge, die ich schon vor dieser Zustimmung geliefert habe, und für alle künftigen. Ich bleibe die Urheberin oder der Urheber. Ich versichere, dass meine Beiträge von mir sind und keine Rechte anderer verletzen.",
  },
  {
    titel: "4. Vertraulich und datensparsam",
    text: "Was ich im HQ sehe, bleibt intern. Ich gebe keine Daten von Schüler:innen und keine Zugangsdaten weiter und nutze sie nur für meine Aufgabe.",
  },
];

/** Muss die Person (noch) zustimmen? Ja, wenn sie nie zugestimmt hat oder nur einer älteren Fassung. */
export function erklaerungOffen(gestimmtFassung: number | null | undefined, aktuell: number = ERKLAERUNG_FASSUNG): boolean {
  return gestimmtFassung == null || gestimmtFassung < aktuell;
}

/** Kurzer Status für die Team-Liste */
export function erklaerungStatus(gestimmtFassung: number | null | undefined, am: Date | null, aktuell: number = ERKLAERUNG_FASSUNG): { text: string; offen: boolean } {
  if (gestimmtFassung == null) return { text: "offen", offen: true };
  if (gestimmtFassung < aktuell) return { text: `Fassung ${gestimmtFassung}, neue Zustimmung offen`, offen: true };
  void am;
  return { text: "zugestimmt", offen: false };
}
