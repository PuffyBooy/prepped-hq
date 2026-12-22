/** Fehlertexte von better-auth auf Deutsch (die Meldungen der Bibliothek sind englisch) */
export function deutsch(fehler: { code?: string; message?: string; status?: number } | null | undefined, standard: string): string {
  if (!fehler) return standard;
  if (fehler.status === 429) return "Zu viele Versuche. Bitte warte ein paar Minuten.";
  switch (fehler.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-Mail oder Passwort stimmt nicht. Nimm die E-Mail, mit der du eingeladen wurdest (nicht die @prepped.at-Postfach-Adresse).";
    case "PASSWORD_TOO_LONG":
      return "Das Passwort ist zu lang (höchstens 128 Zeichen). Beim Kopieren ist vermutlich etwas Zusätzliches mitgekommen.";
    case "PASSWORD_TOO_SHORT":
      return "Das Passwort ist zu kurz (mindestens 12 Zeichen).";
    case "INVALID_ORIGIN":
    case "MISSING_OR_NULL_ORIGIN":
      return "Die Anmeldung kommt von einer fremden Adresse und wurde abgelehnt. Öffne team.prepped.at direkt im Browser.";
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
