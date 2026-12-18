import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { hatZweitenFaktor, nurOwner, pruefe, type Zugriff } from "@/lib/rechte";
import { einstellungenEingabe, ersteFehlermeldung } from "@/lib/team-schemas";
import { Eingabefehler } from "./fehler";

/** Allgemein (Team & Zugänge): Firmenname, Zeitzone, Arbeitszeit, 2FA-Pflicht. */

export type Allgemein = { firmenname: string; zeitzone: string; arbeitszeitVon: string; arbeitszeitBis: string; zfaPflicht: boolean };

export async function allgemeinLesen(): Promise<Allgemein> {
  const zeilen = await db().select({ k: einstellung.schluessel, w: einstellung.wertJson }).from(einstellung);
  const wert = new Map(zeilen.map((z) => [z.k, z.w]));
  const arbeitszeit = (wert.get("arbeitszeit") ?? {}) as { von?: string; bis?: string };
  return {
    firmenname: typeof wert.get("firmenname") === "string" ? (wert.get("firmenname") as string) : "Prepped",
    zeitzone: typeof wert.get("zeitzone") === "string" ? (wert.get("zeitzone") as string) : "Europe/Vienna",
    arbeitszeitVon: arbeitszeit.von ?? "09:00",
    arbeitszeitBis: arbeitszeit.bis ?? "18:00",
    zfaPflicht: wert.get("zfa_pflicht") === true,
  };
}

async function setzen(schluessel: string, wert: unknown) {
  await db()
    .insert(einstellung)
    .values({ schluessel, wertJson: wert })
    .onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: wert, geaendertAm: new Date() } });
}

/** Firmenname, Zeitzone, Arbeitszeit: mit Recht „Team“ */
export async function allgemeinSpeichern(z: Zugriff, roh: unknown): Promise<void> {
  pruefe(z, "team", "schreiben");
  const p = einstellungenEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const e = p.data;
  if (e.arbeitszeitVon >= e.arbeitszeitBis) throw new Eingabefehler("Die Arbeitszeit muss vor dem Ende beginnen.");
  const alt = await allgemeinLesen();
  await setzen("firmenname", e.firmenname);
  await setzen("zeitzone", e.zeitzone);
  const tage = ((await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, "arbeitszeit")))[0]?.w as { tage?: string[] } | undefined)?.tage;
  await setzen("arbeitszeit", { von: e.arbeitszeitVon, bis: e.arbeitszeitBis, tage: tage ?? ["Mo", "Di", "Mi", "Do", "Fr"] });
  const aenderungen = [
    alt.firmenname !== e.firmenname ? `Firmenname: ${e.firmenname}` : null,
    alt.zeitzone !== e.zeitzone ? `Zeitzone: ${e.zeitzone}` : null,
    alt.arbeitszeitVon !== e.arbeitszeitVon || alt.arbeitszeitBis !== e.arbeitszeitBis ? `Arbeitszeit: ${e.arbeitszeitVon}–${e.arbeitszeitBis}` : null,
  ].filter(Boolean);
  if (aenderungen.length) await protokolliere(z.akteur, "Einstellungen geändert", aenderungen.join("; "), "einstellung");
}

/**
 * „2FA Pflicht für alle“: Sonderrecht des Owners, nicht übertragbar.
 * Einschalten geht nur, wenn der Owner selbst schon einen zweiten Faktor hat (2FA oder Passkey). Sonst würde die
 * Pflicht auch ihn aussperren: Er käme nicht mehr zur Team-Seite und könnte sie nicht zurücknehmen.
 */
export async function zfaPflichtSetzen(z: Zugriff, an: boolean): Promise<void> {
  nurOwner(z);
  if (an && !hatZweitenFaktor(z)) {
    throw new Eingabefehler("Richte zuerst selbst 2FA oder einen Passkey ein (unter „Mein Konto“). Sonst sperrt die Pflicht auch dich aus.");
  }
  const alt = (await allgemeinLesen()).zfaPflicht;
  if (alt === an) return;
  await setzen("zfa_pflicht", an);
  await protokolliere(z.akteur, `2FA-Pflicht für alle: ${an ? "eingeschaltet" : "ausgeschaltet"}`, "Einstellungen", "einstellung");
}
