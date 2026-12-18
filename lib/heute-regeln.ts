/**
 * Reine Regeln für die Seite „Heute“ (ohne Datenbank, gut testbar).
 */

/** Tageszeit in Wiener Zeit (CLAUDE.md: Europe/Vienna), unabhängig von der Zeitzone des Servers */
export function wienerStunde(jetzt: Date): number {
  // formatToParts statt format: Die Ausgabe von „de-AT“ kann Zusatztext enthalten („09 Uhr“), die Zahl steht sauber im Teil „hour“
  const teile = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", hourCycle: "h23" }).formatToParts(jetzt);
  return Number(teile.find((t) => t.type === "hour")?.value);
}

export function begruessung(jetzt: Date): string {
  const h = wienerStunde(jetzt);
  if (h < 5) return "Gute Nacht";
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Guten Tag";
  return "Guten Abend";
}

/** „Guten Morgen, Alex.“ + „3 Dinge brauchen dich.“ (docs/SEITEN.md) */
export function heuteSatz(anzahl: number): string {
  if (anzahl === 0) return "Nichts wartet auf dich.";
  if (anzahl === 1) return "1 Ding braucht dich.";
  return `${anzahl} Dinge brauchen dich.`;
}

export function vorname(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** „3 von 4 online“ */
export function onlineText(online: number, gesamt: number): string {
  return `${online} von ${gesamt} online`;
}

/** Wie lange her, in einem Wort („vor 5 Min“, „vor 2 Std“, „gestern“, sonst Datum ist Sache der Anzeige) */
export function vorZeit(zeit: Date, jetzt: Date): string {
  const min = Math.floor((jetzt.getTime() - zeit.getTime()) / 60_000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min`;
  const std = Math.floor(min / 60);
  if (std < 24) return `vor ${std} Std`;
  const tage = Math.floor(std / 24);
  return tage === 1 ? "gestern" : `vor ${tage} Tagen`;
}
