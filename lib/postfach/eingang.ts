import { and, eq, inArray, isNotNull, lt, ne } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { postfachAdresse, postfachGespraech, postfachNachricht } from "@/lib/db/schema";
import { erreichbareKonten, neueMailsHolen, stalwartEingerichtet, type EmpfangeneMail } from "@/lib/integrationen/stalwart";
import { betreffSauber, ERLEDIGT_MONATE, gespraechZuordnen, type Kategorie, type Quelle } from "@/lib/postfach-regeln";

/**
 * Eingang (läuft im hq-worker, ohne Anmeldung): neue Mails per JMAP holen und Gesprächen zuordnen. Kein Zugriffs-Check hier:
 * Der Worker ist das System. Gesehen wird später nur, was `postfach_zugriff` erlaubt (lib/postfach/zugriff.ts).
 */

export type Aufnahme = { gespraechId: string; neu: boolean } | null;

/**
 * Eine Mail aufnehmen. Doppelt gelieferte Mails (gleiche Message-ID in derselben Adresse) werden übersprungen (`null`).
 * Zuordnung nur über Message-ID, In-Reply-To und References; sonst entsteht ein neues Gespräch. Kommt eine Mail zu einem
 * erledigten oder wartenden Gespräch, wird es wieder „Offen“.
 */
export async function mailAufnehmen(adresseId: string, mail: EmpfangeneMail): Promise<Aufnahme> {
  const [schon] = await db().select({ id: postfachNachricht.id }).from(postfachNachricht).where(and(eq(postfachNachricht.adresseId, adresseId), eq(postfachNachricht.messageId, mail.messageId)));
  if (schon) return null;
  const kandidaten = [...new Set([...mail.inReplyTo, ...mail.references])];
  const bekannt = new Map<string, string>();
  if (kandidaten.length) {
    const zeilen = await db().select({ messageId: postfachNachricht.messageId, gespraechId: postfachNachricht.gespraechId }).from(postfachNachricht).where(inArray(postfachNachricht.messageId, kandidaten));
    for (const z of zeilen) if (z.messageId) bekannt.set(z.messageId, z.gespraechId);
  }
  const vorhanden = gespraechZuordnen({ messageId: mail.messageId, inReplyTo: mail.inReplyTo, references: mail.references }, (id) => bekannt.get(id) ?? null);
  let gespraechId = vorhanden;
  let zustId: string | null = null;
  let betreff = betreffSauber(mail.betreff);
  if (vorhanden) {
    const [g] = await db().update(postfachGespraech).set({ status: "offen", erledigtAm: null, letzterEingangAm: mail.zeit, geaendertAm: new Date() }).where(eq(postfachGespraech.id, vorhanden)).returning({ zustId: postfachGespraech.zustId, betreff: postfachGespraech.betreff });
    zustId = g?.zustId ?? null;
    betreff = g?.betreff ?? betreff;
  } else {
    const [g] = await db().insert(postfachGespraech).values({ quelle: "mail", adresseId, betreff, vonName: mail.vonName, vonAdresse: mail.vonAdresse, letzterEingangAm: mail.zeit }).returning({ id: postfachGespraech.id });
    gespraechId = g!.id;
  }
  await db().insert(postfachNachricht).values({
    gespraechId: gespraechId!, richtung: "ein", messageId: mail.messageId, inReplyTo: mail.inReplyTo[0] ?? null, jmapId: mail.jmapId, adresseId,
    von: mail.vonAdresse, an: mail.an, text: mail.text, html: mail.html, zeit: mail.zeit,
  });
  if (zustId) await benachrichtige(zustId, { art: "postfach", text: `Neue Antwort im Gespräch: ${betreff.slice(0, 70)}`, link: `/postfach?gespraech=${gespraechId}` });
  return { gespraechId: gespraechId!, neu: !vorhanden };
}

const kurz = (text: string) => text.replace(/\s+/g, " ").slice(0, 200);

/** Holt neue Mails einer Adresse und speichert den Stand. Rückgabe: Zahl neuer Mails. */
export async function adresseAbholen(adresseId: string, stalwartId: string): Promise<number> {
  const [a] = await db().select({ stand: postfachAdresse.jmapStand }).from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  const r = await neueMailsHolen(stalwartId, a?.stand ?? null);
  let neu = 0;
  for (const m of r.mails) if (await mailAufnehmen(adresseId, m)) neu++;
  await db().update(postfachAdresse).set({ jmapStand: r.stand, zuletztAbgeholtAm: new Date(), fehler: null }).where(eq(postfachAdresse.id, adresseId));
  return neu;
}

/** Alle Postfächer abholen (Worker alle 60 Sekunden). Ein Fehler bei einer Adresse hält die anderen nicht auf. */
export async function alleAbholen(): Promise<{ adressen: number; neu: number; fehler: number; gruende: string[] }> {
  if (!stalwartEingerichtet()) return { adressen: 0, neu: 0, fehler: 0, gruende: [] };
  const adressen = await db().select({ id: postfachAdresse.id, adresse: postfachAdresse.adresse, stalwartId: postfachAdresse.stalwartId }).from(postfachAdresse).where(and(isNotNull(postfachAdresse.stalwartId), ne(postfachAdresse.art, "alias"), ne(postfachAdresse.status, "deaktiviert")));
  let konten: string[] = [];
  let sitzungFehler: string | null = null;
  try { konten = await erreichbareKonten(); } catch (f) { sitzungFehler = f instanceof Error ? f.message : "Stalwart nicht erreichbar."; }
  let neu = 0, fehler = 0;
  const gruende: string[] = [];
  for (const a of adressen) {
    try {
      if (sitzungFehler) throw new Error(sitzungFehler);
      // Die Sitzungsliste nennt beim echten Stalwart nur das eigene Konto des Schlüssels (belegt am 1.1.2027). Darum nicht vorher
      // ablehnen, sondern den Abruf versuchen; nur wenn er scheitert, steht der Hinweis dabei.
      neu += await adresseAbholen(a.id, a.stalwartId!);
    } catch (f) {
      fehler++;
      // nur die Art des Fehlers speichern, nie Mail-Inhalte oder Zugangsdaten
      const roh = f instanceof Error ? f.message : "Abholen fehlgeschlagen.";
      const grund = kurz(!sitzungFehler && !konten.includes(a.stalwartId!) ? `Der Admin-Schlüssel darf dieses Postfach nicht lesen (siehe docs/MAIL.md, Annahmen): ${roh}` : roh);
      gruende.push(`${a.adresse}: ${grund}`);
      await db().update(postfachAdresse).set({ fehler: grund }).where(eq(postfachAdresse.id, a.id));
    }
  }
  return { adressen: adressen.length, neu, fehler, gruende };
}

// ---------- Quelle Prepped (vorbereitet) ----------

/**
 * Ein Eintrag aus der Lese-Schnittstelle von Prepped (Feedback, „Fehler melden“, Wunsch). Die Schnittstelle selbst kommt in
 * Etappe 6 (docs/PLAN.md); bis dahin ruft niemand diese Funktion auf. Hier steht nur, wie ein Eintrag zum Gespräch wird:
 * anonym (kein Name, keine Adresse), nur ein Verweis auf das Konto, doppelt-sicher über `extern_id`.
 */
export type PreppedEintrag = { quelle: Exclude<Quelle, "mail">; externId: string; text: string; zeit: Date; kontoRef?: string | null; betreff?: string; /** nur Schulanfragen: Ansprechperson der Schule (Geschäftskontakt, keine Schüler:innen) */ vonName?: string; vonAdresse?: string };

const KATEGORIE_VON_QUELLE: Record<Exclude<Quelle, "mail">, Kategorie> = { prepped_feedback: "feedback", prepped_fehler: "bug", prepped_wunsch: "feature", prepped_schule: "schulzugang" };
const BETREFF_VON_QUELLE: Record<Exclude<Quelle, "mail">, string> = { prepped_feedback: "Feedback aus Prepped", prepped_fehler: "Fehler gemeldet in Prepped", prepped_wunsch: "Wunsch aus Prepped", prepped_schule: "Schulanfrage aus Prepped" };

/** `ids` (optional) bekommt zu jeder NEU angelegten externId die Gesprächs-ID (so verknüpft das Schul-CRM sein Gespräch) */
export async function preppedAufnehmen(eintraege: PreppedEintrag[], ids?: Map<string, string>): Promise<number> {
  let neu = 0;
  for (const e of eintraege) {
    const [g] = await db()
      .insert(postfachGespraech)
      .values({
        quelle: e.quelle, externId: e.externId, betreff: (e.betreff ?? BETREFF_VON_QUELLE[e.quelle]).slice(0, 200), kategorie: KATEGORIE_VON_QUELLE[e.quelle],
        prio: e.quelle === "prepped_fehler" ? "hoch" : "mittel", vonName: e.vonName ?? "Prepped-Nutzer:in", vonAdresse: e.vonAdresse ?? "", preppedKontoRef: e.kontoRef ?? null, letzterEingangAm: e.zeit,
      })
      .onConflictDoNothing()
      .returning({ id: postfachGespraech.id });
    if (!g) continue;
    ids?.set(e.externId, g.id);
    await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "ein", von: "", an: "", text: e.text, zeit: e.zeit });
    neu++;
  }
  return neu;
}

/** Erledigte Gespräche nach 24 Monaten löschen (docs/MAIL.md, „Speicherdauer“). Gibt die Zahl gelöschter Gespräche zurück. */
export async function altesLoeschen(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt);
  grenze.setMonth(grenze.getMonth() - ERLEDIGT_MONATE);
  const weg = await db().delete(postfachGespraech).where(and(eq(postfachGespraech.status, "erledigt"), lt(postfachGespraech.erledigtAm, grenze))).returning({ id: postfachGespraech.id });
  return weg.length;
}
