/**
 * Seed-Daten für Etappe 0. Nur erfundene Beispieldaten aus entwurf/BRIEF.md, nie echte Schülerdaten.
 *
 * Etappe 0 hat nur die Tabelle `einstellung`. Das Team (Alex, Mia, Jonas, Lena, Sarah), die Kanäle (#general …)
 * und die Aufgaben (PRE-1xx) kommen in den Seed der Etappe, die ihre Tabellen anlegt (Team: Etappe 1,
 * Chat: Etappe 3, Aufgaben: Etappe 4). Die Namen stehen hier schon, damit sie nur noch eingefügt werden müssen.
 */

export const EINSTELLUNGEN: { schluessel: string; wert: unknown }[] = [
  { schluessel: "firmenname", wert: "Prepped" },
  { schluessel: "zeitzone", wert: "Europe/Vienna" },
  { schluessel: "sprache", wert: "de-AT" },
  // Arbeitszeit: Keine Push-Mitteilungen außerhalb (Alex hat unter der Woche meist erst ab 17:00 Zeit)
  { schluessel: "arbeitszeit", wert: { von: "09:00", bis: "18:00", tage: ["Mo", "Di", "Mi", "Do", "Fr"] } },
  // 2FA ist freiwillig, der Owner kann die Pflicht einschalten (docs/ARCHITEKTUR.md)
  { schluessel: "zfa_pflicht", wert: false },
];

export const TEAM_BEISPIEL = [
  { name: "Alex Hoebe", rolle: "Owner", farbe: "#c6f432" },
  { name: "Mia Berger", rolle: "Social Media", farbe: "#fde68a" },
  { name: "Jonas Leitner", rolle: "Entwicklung", farbe: "#bfdbfe" },
  { name: "Lena Kraus", rolle: "Support", farbe: "#fecaca" },
  { name: "Sarah Wimmer", rolle: "Extern", farbe: "#ddd6fe" },
] as const;

export const KANAELE_BEISPIEL = [
  "general", "announcements", "product", "development", "bugs", "design",
  "social", "marketing", "support", "ideas", "releases", "growth",
] as const;
