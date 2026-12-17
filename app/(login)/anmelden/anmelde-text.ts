/** Fehlertexte von better-auth auf Deutsch (die Meldungen der Bibliothek sind englisch) */
export function deutsch(fehler: { code?: string; message?: string; status?: number } | null | undefined, standard: string): string {
  if (!fehler) return standard;
  if (fehler.status === 429) return "Zu viele Versuche. Bitte warte ein paar Minuten.";
  switch (fehler.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-Mail oder Passwort stimmt nicht.";
    case "INVALID_CODE":
    case "INVALID_TWO_FACTOR_CODE":
    case "INVALID_BACKUP_CODE":
      return "Dieser Code passt nicht. Der Code aus der App wechselt alle 30 Sekunden.";
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Zu viele falsche Codes. Bitte warte 15 Minuten.";
    default:
      return standard;
  }
}
