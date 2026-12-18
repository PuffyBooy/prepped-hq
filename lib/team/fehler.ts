/** Eine Eingabe stimmt nicht (Text steht in der Oberfläche, darum auf Deutsch und ohne Technik). */
export class Eingabefehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Eingabefehler";
  }
}

/** Farben für Avatare neuer Konten (aus dem Entwurf, BRIEF.md); Alex als Owner hat Limette */
export const AVATAR_FARBEN = ["#fde68a", "#bfdbfe", "#fecaca", "#ddd6fe", "#bbf7d0", "#fed7aa"] as const;
export const OWNER_FARBE = "#c6f432";
