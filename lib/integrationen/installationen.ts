import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Etappe 15: Mehrere Prepped-Installationen. Das HQ liest aus jeder Installation (eigene Datenbank, derselbe Code und dieselbe
 * Schnittstelle /api/intern/hq/*, eigener HQ-Schlüssel) nur Zahlen, Konten-Basisdaten, Meldungen, Schul-Anfragen und Wünsche. Die
 * Datenbanken bleiben getrennt. Eine neue Installation = ein neuer Eintrag in `INSTALLATIONEN` (kein neuer Code).
 *
 * Welche Installation gerade gilt, steht in einem Kontext (AsyncLocalStorage, `installationKontext`), damit nicht jeder Aufrufer des
 * Clients (lib/integrationen/prepped.ts) einen Parameter durchreichen muss. Ohne Kontext gilt `STANDARD_INSTALLATION` („prepped“).
 * Dieses Modul ist reine Logik ohne Datenbank und ohne Framework (testbar, auch im Worker nutzbar).
 */

export type InstallationDef = {
  /** stabile Kennung, steht in der Datenbank (Spalte `installation`) und im Cookie */
  kennung: string;
  name: string;
  schluesselEnv: string;
  urlEnv: string;
  /** Adresse ohne Docker-Netz (Docker-Override setzt im Netz eine eigene) */
  urlStandard: string;
  /** Link „Im Admin öffnen“ (nur ein Verweis für Menschen, nie für Aufrufe) */
  adminEnv: string;
  adminStandard: string;
  /** Präfix für Schlüssel im Zwischenspeicher und für externe IDs im Postfach; „prepped“ bleibt leer (unverändert wie vor Etappe 15) */
  praefix: string;
};

export const STANDARD_INSTALLATION = "prepped";

export const INSTALLATIONEN: readonly InstallationDef[] = [
  { kennung: "prepped", name: "prepped.at", schluesselEnv: "PREPPED_HQ_SCHLUESSEL", urlEnv: "PREPPED_INTERN_URL", urlStandard: "http://127.0.0.1:3020", adminEnv: "PREPPED_ADMIN_URL", adminStandard: "https://prepped.at/admin", praefix: "" },
  { kennung: "sacre-coeur", name: "Sacré Coeur", schluesselEnv: "SC_HQ_SCHLUESSEL", urlEnv: "SC_INTERN_URL", urlStandard: "http://127.0.0.1:3010", adminEnv: "SC_ADMIN_URL", adminStandard: "https://sacrecoeur.prepped.at/admin", praefix: "sc:" },
];

export type Installation = { kennung: string; name: string; url: string; adminUrl: string; praefix: string; eingerichtet: boolean };

/** Schlüssel nie in die Liste, die an Seiten geht: `schluessel` nur über `installationSchluessel` im Client */
export function installationen(env: NodeJS.ProcessEnv = process.env, defs: readonly InstallationDef[] = INSTALLATIONEN): Installation[] {
  return defs.map((d) => ({
    kennung: d.kennung,
    name: d.name,
    url: (env[d.urlEnv]?.trim() || d.urlStandard).replace(/\/$/, ""),
    adminUrl: env[d.adminEnv]?.trim() || d.adminStandard,
    praefix: d.praefix,
    eingerichtet: Boolean(env[d.schluesselEnv]?.trim()),
  }));
}

export const eingerichteteInstallationen = (env: NodeJS.ProcessEnv = process.env): Installation[] => installationen(env).filter((i) => i.eingerichtet);

export const installationFinden = (kennung: string | null | undefined, env: NodeJS.ProcessEnv = process.env): Installation | undefined =>
  installationen(env).find((i) => i.kennung === kennung);

/** Der Schlüssel genau EINER Installation. Nur der Client in prepped.ts ruft das auf. */
export function installationSchluessel(kennung: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const d = INSTALLATIONEN.find((x) => x.kennung === kennung);
  return d ? env[d.schluesselEnv]?.trim() || null : null;
}

export const installationKontext = new AsyncLocalStorage<string>();

/** Die gerade gültige Installation (Kontext, sonst „prepped“) */
export const aktiveInstallation = (): string => installationKontext.getStore() ?? STANDARD_INSTALLATION;

/** Führt `arbeit` für eine Installation aus (alle Lese- und Aktionsfunktionen darin gehen an diese Installation) */
export const mitInstallation = <T>(kennung: string, arbeit: () => Promise<T>): Promise<T> => installationKontext.run(kennung, arbeit);

export const aktivePraefix = (): string => installationFinden(aktiveInstallation())?.praefix ?? `${aktiveInstallation()}:`;

/** Präfix für die externe ID in Postfach-Gesprächen (z. B. Schulanfragen): „prepped“ bleibt unverändert */
export const externIdMitPraefix = (id: string): string => `${aktivePraefix()}${id}`;

/** Prüft einen Cookie-Wert gegen die Liste der EINGERICHTETEN Installationen; alles andere ergibt die Standard-Installation */
export function installationAusCookie(wert: string | null | undefined, env: NodeJS.ProcessEnv = process.env): string {
  const i = eingerichteteInstallationen(env).find((x) => x.kennung === wert);
  return i ? i.kennung : STANDARD_INSTALLATION;
}

export const INSTALLATION_COOKIE = "hq_installation";

/**
 * Führt `arbeit` nacheinander für jede eingerichtete Installation aus (Worker-Jobs). Fällt eine Installation aus, laufen die anderen
 * trotzdem weiter; der Fehler wird ohne Schlüssel protokolliert.
 */
export async function fuerJedeInstallation<T>(arbeit: (i: Installation) => Promise<T>, env: NodeJS.ProcessEnv = process.env): Promise<{ installation: string; ergebnis?: T; fehler?: string }[]> {
  const aus: { installation: string; ergebnis?: T; fehler?: string }[] = [];
  for (const i of eingerichteteInstallationen(env)) {
    try {
      aus.push({ installation: i.kennung, ergebnis: await mitInstallation(i.kennung, () => arbeit(i)) });
    } catch (f) {
      aus.push({ installation: i.kennung, fehler: f instanceof Error ? f.name : "Fehler" });
      console.error(`Abgleich ${i.name}:`, f instanceof Error ? f.message : f);
    }
  }
  return aus;
}
