import { eq } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { mitgliedschaftenFuerRolle } from "@/lib/chat/standard";
import { db } from "@/lib/db";
import { konto, rolle, teamSitzung } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { nurOwner, pruefe, type Zugriff } from "@/lib/rechte";
import { datumZuEndeDesTages, ersteFehlermeldung, rolleWechseln } from "@/lib/team-schemas";
import { Eingabefehler } from "./fehler";

/** Konten: Rolle wechseln, Zugang entfernen/wiederherstellen, Ablaufdatum, Sitzungen beenden. */

type Ziel = { id: string; name: string; email: string; status: string; bis: Date | null; rolleSchluessel: string | null; rolleName: string | null };

async function ziel(kontoId: string): Promise<Ziel> {
  const [k] = await db()
    .select({ id: konto.id, name: konto.name, email: konto.email, status: konto.status, bis: konto.bis, rolleSchluessel: rolle.schluessel, rolleName: rolle.name })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.id, kontoId));
  if (!k) throw new Eingabefehler("Dieses Konto gibt es nicht.");
  return k;
}

/** Wer darf an diesem Konto etwas ändern? Nie an sich selbst, nie am Owner, Admins nur der Owner. */
function verwaltbar(z: Zugriff, k: Ziel) {
  if (k.id === z.konto.id) throw new Eingabefehler("Das eigene Konto kann man hier nicht ändern.");
  if (k.rolleSchluessel === "owner") throw new Eingabefehler("Das Owner-Konto kann man hier nicht ändern.");
  if (k.rolleSchluessel === "admin") nurOwner(z);
}

/** „Zugang entfernen“: Konto sperren und alle Sitzungen beenden (wirkt sofort) */
export async function zugangEntfernen(z: Zugriff, kontoId: string): Promise<void> {
  pruefe(z, "team", "schreiben");
  const k = await ziel(kontoId);
  verwaltbar(z, k);
  await db().update(konto).set({ status: "gesperrt", gesperrtBis: null, updatedAt: new Date() }).where(eq(konto.id, kontoId));
  await db().delete(teamSitzung).where(eq(teamSitzung.userId, kontoId));
  await protokolliere(z.akteur, "Zugang entfernt (gesperrt)", `${k.name} (${k.email})`, "konto");
}

export async function zugangWiederherstellen(z: Zugriff, kontoId: string): Promise<void> {
  pruefe(z, "team", "schreiben");
  const k = await ziel(kontoId);
  verwaltbar(z, k);
  if (k.bis && k.bis.getTime() < Date.now()) throw new Eingabefehler("Das Ablaufdatum ist vorbei. Setze zuerst ein neues Datum bei „Zugriff bis“.");
  await db().update(konto).set({ status: "aktiv", gesperrtBis: null, updatedAt: new Date() }).where(eq(konto.id, kontoId));
  await protokolliere(z.akteur, "Zugang wiederhergestellt", `${k.name} (${k.email})`, "konto");
}

/** „Zugriff bis“ ändern (leer = unbefristet). Für Externe nicht leer. */
export async function zugriffBisSetzen(z: Zugriff, kontoId: string, datum: string | null): Promise<void> {
  pruefe(z, "team", "schreiben");
  const k = await ziel(kontoId);
  verwaltbar(z, k);
  if (datum !== null && !/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Eingabefehler("Bitte ein Datum angeben.");
  if (datum === null && k.rolleSchluessel === "extern") throw new Eingabefehler("Externe brauchen ein Ablaufdatum.");
  const bis = datum ? datumZuEndeDesTages(datum) : null;
  await db().update(konto).set({ bis, updatedAt: new Date() }).where(eq(konto.id, kontoId));
  await protokolliere(z.akteur, `Zugriff bis: ${datum ?? "unbefristet"}`, `${k.name} (${k.email})`, "konto");
}

/** Rolle wechseln: Sonderrecht des Owners (docs/ARCHITEKTUR.md). Wirkt sofort, weil Rechte bei jeder Anfrage gelesen werden. */
export async function rolleAendern(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const p = rolleWechseln.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const k = await ziel(p.data.kontoId);
  verwaltbar(z, k);
  const [neu] = await db().select({ id: rolle.id, name: rolle.name, schluessel: rolle.schluessel }).from(rolle).where(eq(rolle.id, p.data.rolleId));
  if (!neu) throw new Eingabefehler("Diese Rolle gibt es nicht.");
  if (neu.schluessel === "owner") throw new Eingabefehler("Die Rolle Owner kann man nicht vergeben.");
  if (neu.schluessel === "extern" && !k.bis) throw new Eingabefehler("Für Externe braucht es zuerst ein Ablaufdatum („Zugriff bis“).");
  // Mit einer anderen Rolle verfällt die Erlaubnis zur Selbst-Freigabe von Social-Posts; der Owner erlaubt sie bei Bedarf neu
  await db().update(konto).set({ rolleId: neu.id, socialSelbstFreigeben: false, updatedAt: new Date() }).where(eq(konto.id, k.id));
  await protokolliere(z.akteur, `Rolle: ${k.rolleName ?? "keine"} → ${neu.name}`, `${k.name} (${k.email})`, "rolle");
  // Chat: Mitgliedschaften zur neuen Rolle passend machen (Externe verlieren alle, andere bekommen die Start-Kanäle)
  await mitgliedschaftenFuerRolle(db() as never, k.id, neu.schluessel);
  // Die Person erfährt es in der Glocke (wirkt sofort, weil Rechte bei jeder Anfrage gelesen werden)
  await benachrichtige(k.id, { art: "rolle", text: `Deine Rolle ist jetzt ${neu.name}.`, link: "/" });
}

/** Sitzung beenden: die eigene immer, fremde nur mit Recht „Team“ (schreiben) */
export async function sitzungBeenden(z: Zugriff, sitzungId: string): Promise<void> {
  const [s] = await db().select({ kontoId: teamSitzung.userId, geraet: teamSitzung.userAgent }).from(teamSitzung).where(eq(teamSitzung.id, sitzungId));
  if (!s) throw new Eingabefehler("Diese Sitzung gibt es nicht mehr.");
  const fremd = s.kontoId !== z.konto.id;
  if (fremd) pruefe(z, "team", "schreiben");
  await db().delete(teamSitzung).where(eq(teamSitzung.id, sitzungId));
  if (fremd) {
    const k = await ziel(s.kontoId);
    await protokolliere(z.akteur, "Sitzung beendet", `${k.name}: ${s.geraet ?? "Gerät"}`, "sicherheit");
  }
}
