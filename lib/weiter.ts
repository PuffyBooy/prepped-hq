/**
 * „Nach der Anmeldung weiter zu …“: nur Pfade im HQ selbst (beginnen mit einem Schrägstrich, nie „//“ oder „/\“, keine Zeilenumbrüche).
 * Alles andere wird zu `null`, damit die Anmeldung nie zu einer fremden Seite weiterleitet (Open Redirect).
 */
export function sichererPfad(roh: string | string[] | undefined | null): string | null {
  const w = Array.isArray(roh) ? roh[0] : roh;
  if (!w || w.length > 2000 || !w.startsWith("/") || w.startsWith("//") || w.startsWith("/\\") || /[\r\n\t\\]/.test(w)) return null;
  return w;
}
