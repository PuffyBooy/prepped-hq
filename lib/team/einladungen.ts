import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { einladung, konto, rolle } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { datumZuEndeDesTages, einladungEingabe, ersteFehlermeldung } from "@/lib/team-schemas";
import { einladungGueltigBis, neuerToken, tokenHash } from "@/lib/token";
import { Eingabefehler } from "./fehler";
import { stalwartEingerichtet, stalwartFehlt } from "@/lib/integrationen/stalwart";
import { lokalTeilFehler, vollAdresse } from "@/lib/postfach-regeln";
import { postfachAdresse } from "@/lib/db/schema";
import { verwaltenPruefen } from "@/lib/postfach/zugriff";
import { einrichtungPruefen, einrichtungText } from "./einrichtung";
import { vorlagenLesen } from "./vorlagen";

/** Einladungen: Link 7 Tage gültig, Token nur als Hash in der Datenbank (lib/token.ts). Keine Selbst-Registrierung. */

export type NeueEinladung = { id: string; token: string; mail: string; rolleName: string; bis: Date | null; gueltigBis: Date; adresse: string | null };

export async function einladen(z: Zugriff, roh: unknown): Promise<NeueEinladung> {
  pruefe(z, "team", "schreiben");
  const p = einladungEingabe.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const e = p.data;

  const [r] = await db().select({ id: rolle.id, name: rolle.name, schluessel: rolle.schluessel }).from(rolle).where(eq(rolle.id, e.rolleId));
  if (!r) throw new Eingabefehler("Diese Rolle gibt es nicht.");
  // Owner entsteht nur per Skript, Admin vergibt nur der Owner (sonst könnte ein Admin sich selbst Macht verschaffen)
  if (r.schluessel === "owner") throw new Eingabefehler("Die Rolle Owner kann man nicht vergeben.");
  if (r.schluessel === "admin" && !z.istOwner) throw new KeinZugriffFehler("Die Rolle Admin darf nur der Owner vergeben.");
  if (r.schluessel === "extern" && !e.bis) throw new Eingabefehler("Für Externe braucht es ein Ablaufdatum.");

  const bis = e.bis ? datumZuEndeDesTages(e.bis) : null;
  if (bis && bis.getTime() < Date.now()) throw new Eingabefehler("Das Ablaufdatum liegt in der Vergangenheit.");

  const [vorhanden] = await db().select({ id: konto.id }).from(konto).where(eq(konto.email, e.mail));
  if (vorhanden) throw new Eingabefehler("Zu dieser Adresse gibt es schon ein Konto.");

  // Gleich eine Adresse mitanlegen: alles vorab prüfen, damit die Einladung nicht halb fertig ist
  const postfachLokal = e.postfachLokal ? e.postfachLokal : null;
  if (postfachLokal) {
    verwaltenPruefen(z);
    const f = lokalTeilFehler(postfachLokal);
    if (f) throw new Eingabefehler(f);
    if (!stalwartEingerichtet()) throw new Eingabefehler(`Der Mail-Server ist noch nicht verbunden: ${stalwartFehlt()} Lade die Person ohne Adresse ein oder verbinde zuerst den Mail-Server.`);
    const adresse = vollAdresse(postfachLokal);
    const [belegt] = await db().select({ id: postfachAdresse.id }).from(postfachAdresse).where(eq(postfachAdresse.adresse, adresse));
    if (belegt) throw new Eingabefehler(`${adresse} gibt es schon.`);
    // dieselbe Adresse darf nicht in zwei offenen Einladungen stehen
    const [reserviert] = await db().select({ id: einladung.id }).from(einladung).where(and(eq(einladung.postfachLokal, postfachLokal), isNull(einladung.angenommenAm), gt(einladung.gueltigBis, new Date()), ne(einladung.mail, e.mail)));
    if (reserviert) throw new Eingabefehler(`${adresse} ist schon für eine andere offene Einladung vorgesehen.`);
  }

  const vorlagen = await vorlagenLesen();
  const einrichtung = einrichtungPruefen(e.einrichtung, vorlagen.map((v) => v.schluessel));

  const { token, hash } = neuerToken();
  const gueltigBis = einladungGueltigBis();
  // eine ältere, noch offene Einladung an dieselbe Adresse wird ersetzt
  await db().delete(einladung).where(and(eq(einladung.mail, e.mail), isNull(einladung.angenommenAm)));
  const [neu] = await db()
    .insert(einladung)
    .values({ mail: e.mail, rolleId: r.id, bereiche: e.bereiche.length ? e.bereiche : null, bis, postfachLokal, einrichtung, tokenHash: hash, gueltigBis, eingeladenVon: z.akteur.id })
    .returning({ id: einladung.id });
  if (!neu) throw new Error("Einladung wurde nicht gespeichert.");

  const zusatz = [e.bis ? `bis ${e.bis}` : null, e.bereiche.length ? `Bereiche: ${e.bereiche.join(", ")}` : null, postfachLokal ? `mit Adresse ${vollAdresse(postfachLokal)}` : null, einrichtung ? `Einrichtung: ${einrichtungText(einrichtung, Object.fromEntries(vorlagen.map((v) => [v.schluessel, v.name])))}` : null].filter(Boolean).join(", ");
  await protokolliere(z.akteur, `Eingeladen als ${r.name}${zusatz ? ` (${zusatz})` : ""}`, e.mail, "einladung");
  return { id: neu.id, token, mail: e.mail, rolleName: r.name, bis, gueltigBis, adresse: postfachLokal ? vollAdresse(postfachLokal) : null };
}

export async function einladungGesendet(id: string): Promise<void> {
  await db().update(einladung).set({ gesendet: new Date() }).where(eq(einladung.id, id));
}

/** Neuer Link für eine offene Einladung („Erneut senden“): der alte Link wird dabei ungültig */
export async function einladungErneuern(z: Zugriff, id: string): Promise<NeueEinladung> {
  pruefe(z, "team", "schreiben");
  const [alt] = await db()
    .select({ mail: einladung.mail, bis: einladung.bis, postfachLokal: einladung.postfachLokal, rolleName: rolle.name })
    .from(einladung)
    .innerJoin(rolle, eq(einladung.rolleId, rolle.id))
    .where(and(eq(einladung.id, id), isNull(einladung.angenommenAm)));
  if (!alt) throw new Eingabefehler("Diese Einladung gibt es nicht mehr.");
  const { token, hash } = neuerToken();
  const gueltigBis = einladungGueltigBis();
  await db().update(einladung).set({ tokenHash: hash, gueltigBis, gesendet: null }).where(eq(einladung.id, id));
  await protokolliere(z.akteur, "Einladung erneut verschickt", alt.mail, "einladung");
  return { id, token, mail: alt.mail, rolleName: alt.rolleName, bis: alt.bis, gueltigBis, adresse: alt.postfachLokal ? vollAdresse(alt.postfachLokal) : null };
}

export async function einladungZurueckziehen(z: Zugriff, id: string): Promise<void> {
  pruefe(z, "team", "schreiben");
  const [weg] = await db().delete(einladung).where(and(eq(einladung.id, id), isNull(einladung.angenommenAm))).returning({ mail: einladung.mail });
  if (!weg) throw new Eingabefehler("Diese Einladung gibt es nicht mehr.");
  await protokolliere(z.akteur, "Einladung zurückgezogen", weg.mail, "einladung");
}

export type EinladungInfo = { id: string; mail: string; rolleName: string; einladerName: string; bis: Date | null; gueltigBis: Date; resttage: number };

const TAG_MS = 24 * 60 * 60 * 1000;

/** Ist der Link gültig (richtiger Token, nicht abgelaufen, nicht benutzt)? Sonst `null`, ohne zu verraten, warum. */
export async function einladungPruefen(token: string): Promise<EinladungInfo | null> {
  if (token.length < 20 || token.length > 200) return null;
  const [e] = await db()
    .select({ id: einladung.id, mail: einladung.mail, bis: einladung.bis, gueltigBis: einladung.gueltigBis, rolleName: rolle.name, einlader: konto.name })
    .from(einladung)
    .innerJoin(rolle, eq(einladung.rolleId, rolle.id))
    .leftJoin(konto, eq(einladung.eingeladenVon, konto.id))
    .where(and(eq(einladung.tokenHash, tokenHash(token)), isNull(einladung.angenommenAm), gt(einladung.gueltigBis, new Date())));
  if (!e) return null;
  const resttage = Math.max(1, Math.ceil((e.gueltigBis.getTime() - Date.now()) / TAG_MS));
  return { id: e.id, mail: e.mail, rolleName: e.rolleName, einladerName: e.einlader ?? "Das Team", bis: e.bis, gueltigBis: e.gueltigBis, resttage };
}

export async function offeneEinladungen() {
  return db()
    .select({
      id: einladung.id, mail: einladung.mail, bis: einladung.bis, bereiche: einladung.bereiche,
      gueltigBis: einladung.gueltigBis, gesendet: einladung.gesendet, postfachLokal: einladung.postfachLokal, einrichtung: einladung.einrichtung, rolleName: rolle.name,
    })
    .from(einladung)
    .innerJoin(rolle, eq(einladung.rolleId, rolle.id))
    .where(isNull(einladung.angenommenAm))
    .orderBy(desc(einladung.erstelltAm));
}
