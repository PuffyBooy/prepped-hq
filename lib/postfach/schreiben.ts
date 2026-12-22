import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { db } from "@/lib/db";
import { aufgabe, konto, postfachAdresse, postfachGespraech, postfachNachricht, postfachSignatur, rolle } from "@/lib/db/schema";
import type { Verknuepfung } from "@/lib/db/schema-postfach";
import { mailsLoeschen, mailUeberStalwartSenden, stalwartEingerichtet, StalwartFehler } from "@/lib/integrationen/stalwart";
import { protokolliere } from "@/lib/protokoll";
import { esc, signaturText } from "@/lib/postfach-signatur";
import { antwortBetreff, MAX_NOTIZ, MAX_TEXT, type GespraechStatus, type Kategorie, type Prio } from "@/lib/postfach-regeln";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { gespraechZugang, sichtbareAdressIds, schreibenPruefen, zustaendigPruefen, type GespraechZeileDb } from "./zugriff";

/** Änderungen an Gesprächen: Felder, Notizen, Antworten (JMAP über Stalwart), Verknüpfung mit Aufgaben, Eskalieren. */

export type FelderAenderung = { status?: GespraechStatus; prio?: Prio; kategorie?: Kategorie; zustId?: string | null };

async function felderSetzen(z: Zugriff, g: GespraechZeileDb, f: FelderAenderung): Promise<void> {
  const set: Partial<typeof postfachGespraech.$inferInsert> = { geaendertAm: new Date() };
  if (f.status) { set.status = f.status; set.erledigtAm = f.status === "erledigt" ? new Date() : null; }
  if (f.prio) set.prio = f.prio;
  if (f.kategorie) set.kategorie = f.kategorie;
  if (f.zustId !== undefined) {
    await zustaendigPruefen(f.zustId, g);
    set.zustId = f.zustId;
  }
  await db().update(postfachGespraech).set(set).where(eq(postfachGespraech.id, g.id));
  if (f.zustId && f.zustId !== z.konto.id && f.zustId !== g.zustId) {
    await benachrichtige(f.zustId, { art: "postfach", text: `${z.konto.name} hat dir ein Gespräch zugewiesen: ${g.betreff.slice(0, 70)}`, link: `/postfach?gespraech=${g.id}` });
  }
}

export async function gespraechAendern(z: Zugriff, id: string, f: FelderAenderung): Promise<void> {
  schreibenPruefen(z);
  await felderSetzen(z, await gespraechZugang(z, id), f);
}

/** Mehrfachauswahl: Zuweisen oder als erledigt. Jedes Gespräch wird einzeln auf Sichtbarkeit geprüft. */
export async function sammelAendern(z: Zugriff, ids: string[], f: Pick<FelderAenderung, "status" | "zustId">): Promise<{ geaendert: number }> {
  schreibenPruefen(z);
  let n = 0;
  for (const id of ids) {
    await felderSetzen(z, await gespraechZugang(z, id), f);
    n++;
  }
  return { geaendert: n };
}

export async function notizSchreiben(z: Zugriff, id: string, text: string): Promise<void> {
  schreibenPruefen(z);
  const g = await gespraechZugang(z, id);
  const t = text.trim();
  if (!t) throw new Eingabefehler("Die Notiz darf nicht leer sein.");
  if (t.length > MAX_NOTIZ) throw new Eingabefehler(`Höchstens ${MAX_NOTIZ} Zeichen.`);
  await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "intern", intern: true, autorId: z.konto.id, von: z.konto.name, text: t });
  await db().update(postfachGespraech).set({ geaendertAm: new Date() }).where(eq(postfachGespraech.id, g.id));
}

const zuHtml = (text: string): string => `<div style="font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111111">${esc(text).replace(/\r?\n/g, "<br>")}</div>`;

/**
 * Antwort senden. Nur ein Mensch löst das aus (Knopf „Senden“), nie automatisch. Der Absender ist die Adresse des Gesprächs,
 * die Signatur (kompakt, bei Antworten) hängt das HQ selbst an. Danach steht das Gespräch auf „Wartet auf Antwort“.
 * Klappt der Versand nicht, wird nichts gespeichert und der Text bleibt im Formular.
 */
export async function antworten(z: Zugriff, id: string, text: string): Promise<{ nachrichtId: string }> {
  schreibenPruefen(z);
  const g = await gespraechZugang(z, id);
  const t = text.trim();
  if (!t) throw new Eingabefehler("Die Antwort darf nicht leer sein.");
  if (t.length > MAX_TEXT) throw new Eingabefehler(`Höchstens ${MAX_TEXT} Zeichen.`);
  if (g.quelle !== "mail" || !g.adresseId || !g.vonAdresse) throw new Eingabefehler("Auf dieses Gespräch kann nicht per Mail geantwortet werden (es kommt aus Prepped). Antworten läuft dort über die Antwortvorlagen in Meldungen.");
  const [adr] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, g.adresseId));
  if (!adr || adr.art === "alias" || !adr.stalwartId) throw new Eingabefehler("Diese Adresse hat kein eigenes Postfach, von ihr kann nicht gesendet werden.");
  if (!stalwartEingerichtet()) throw new Eingabefehler("Der Mail-Server ist noch nicht verbunden (STALWART_URL und STALWART_ADMIN_TOKEN fehlen). Es wurde nichts gesendet.");
  const [sig] = await db().select().from(postfachSignatur).where(eq(postfachSignatur.adresseId, adr.id));
  const letzte = await db()
    .select({ messageId: postfachNachricht.messageId, richtung: postfachNachricht.richtung })
    .from(postfachNachricht)
    .where(and(eq(postfachNachricht.gespraechId, g.id), sql`${postfachNachricht.messageId} is not null`, sql`${postfachNachricht.richtung} <> 'intern'`))
    .orderBy(sql`${postfachNachricht.zeit} desc`)
    .limit(10);
  const bezug = letzte[0]?.messageId ? `<${letzte[0].messageId}>` : null;
  const refs = letzte.map((m) => `<${m.messageId}>`).reverse();
  const anzeigeName = sig?.name ?? adr.adresse;
  const textMitSignatur = sig ? `${t}\n\n${signaturText({ vorlage: sig.vorlage === "team" ? "team" : "persoenlich", name: sig.name, rolle: sig.rolle, telefon: sig.telefon, mail: adr.adresse })}` : t;
  const html = sig ? `${zuHtml(t)}<br>${sig.kompaktHtml}` : zuHtml(t);
  let gesendet: { jmapId: string; messageId: string };
  try {
    gesendet = await mailUeberStalwartSenden(adr.stalwartId, { vonAdresse: adr.adresse, vonName: anzeigeName, an: g.vonAdresse, betreff: antwortBetreff(g.betreff), text: textMitSignatur, html, inReplyTo: bezug, references: refs });
  } catch (fehler) {
    if (fehler instanceof StalwartFehler) throw new Eingabefehler(`Die Mail wurde nicht gesendet: ${fehler.message}`);
    throw fehler;
  }
  const [n] = await db()
    .insert(postfachNachricht)
    .values({ gespraechId: g.id, richtung: "aus", messageId: gesendet.messageId, inReplyTo: letzte[0]?.messageId ?? null, jmapId: gesendet.jmapId, adresseId: adr.id, von: adr.adresse, an: g.vonAdresse, text: t, html, autorId: z.konto.id })
    .returning({ id: postfachNachricht.id });
  await db().update(postfachGespraech).set({ status: "wartet", erledigtAm: null, geaendertAm: new Date() }).where(eq(postfachGespraech.id, g.id));
  // Senden nach außen steht im Protokoll (nur die Adresse des Postfachs, nie Inhalt oder Empfänger:in)
  await protokolliere(z.akteur, `Antwort aus dem Postfach ${adr.adresse} gesendet`, g.id, "postfach");
  return { nachrichtId: n!.id };
}

const MAIL_AN = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;

/**
 * Neue Mail an eine Adresse ohne bestehendes Gespräch. Nur ein Mensch löst das aus (bei der KI: erst nach Bestätigung). Absender ist
 * eine Postfach-Adresse, die die Person sehen darf; die Signatur hängt das HQ an. Danach gibt es ein Gespräch mit Status „Wartet auf Antwort“.
 */
/** Prüft Absender (sichtbar, mit Postfach), Empfänger, Betreff, Text und Mail-Server, ohne zu senden (auch für die Vorschau bei der KI) */
export async function neueMailPruefen(z: Zugriff, e: { adresse: string; an: string; betreff: string; text: string }) {
  pruefe(z, "postfach", "lesen"); // die Vorschau der KI läuft mit Nur-Lesen-Zugriff; das Schreibrecht prüft neueMailSenden beim Bestätigen
  const an = e.an.trim().toLowerCase(), t = e.text.trim(), betreff = e.betreff.trim();
  if (!MAIL_AN.test(an) || an.length > 200) throw new Eingabefehler("Das ist keine gültige Empfänger-Adresse.");
  if (!t) throw new Eingabefehler("Die Mail darf nicht leer sein.");
  if (t.length > MAX_TEXT) throw new Eingabefehler(`Höchstens ${MAX_TEXT} Zeichen.`);
  if (!betreff || betreff.length > 200 || /[\r\n]/.test(betreff)) throw new Eingabefehler("Bitte einen einzeiligen Betreff bis 200 Zeichen angeben.");
  const [adr] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, e.adresse.trim().toLowerCase()));
  if (!adr || !(await sichtbareAdressIds(z)).includes(adr.id)) throw new Eingabefehler("Diese Absender-Adresse gibt es nicht, oder du hast darauf keinen Zugriff.");
  if (adr.art === "alias" || !adr.stalwartId) throw new Eingabefehler("Diese Adresse hat kein eigenes Postfach, von ihr kann nicht gesendet werden.");
  if (!stalwartEingerichtet()) throw new Eingabefehler("Der Mail-Server ist noch nicht verbunden (STALWART_URL und STALWART_ADMIN_TOKEN fehlen). Es wurde nichts gesendet.");
  return { adr: { ...adr, stalwartId: adr.stalwartId }, an, t, betreff };
}

export async function neueMailSenden(z: Zugriff, e: { adresse: string; an: string; betreff: string; text: string }): Promise<{ gespraechId: string }> {
  schreibenPruefen(z);
  const { adr, an, t, betreff } = await neueMailPruefen(z, e);
  const [sig] = await db().select().from(postfachSignatur).where(eq(postfachSignatur.adresseId, adr.id));
  const textMitSignatur = sig ? `${t}\n\n${signaturText({ vorlage: sig.vorlage === "team" ? "team" : "persoenlich", name: sig.name, rolle: sig.rolle, telefon: sig.telefon, mail: adr.adresse })}` : t;
  const html = sig ? `${zuHtml(t)}<br>${sig.kompaktHtml}` : zuHtml(t);
  let gesendet: { jmapId: string; messageId: string };
  try {
    gesendet = await mailUeberStalwartSenden(adr.stalwartId, { vonAdresse: adr.adresse, vonName: sig?.name ?? adr.adresse, an, betreff, text: textMitSignatur, html, inReplyTo: null, references: [] });
  } catch (fehler) {
    if (fehler instanceof StalwartFehler) throw new Eingabefehler(`Die Mail wurde nicht gesendet: ${fehler.message}`);
    throw fehler;
  }
  const [g] = await db().insert(postfachGespraech).values({ quelle: "mail", adresseId: adr.id, betreff, vonAdresse: an, status: "wartet" }).returning({ id: postfachGespraech.id });
  await db().insert(postfachNachricht).values({ gespraechId: g!.id, richtung: "aus", messageId: gesendet.messageId, jmapId: gesendet.jmapId, adresseId: adr.id, von: adr.adresse, an, text: t, html, autorId: z.konto.id });
  await protokolliere(z.akteur, `Neue Mail aus dem Postfach ${adr.adresse} gesendet`, g!.id, "postfach");
  return { gespraechId: g!.id };
}

const ARTEN = { aufgabe: { vorsatz: "", name: "Aufgabe" }, bug: { vorsatz: "Bug: ", name: "Bug" }, idee: { vorsatz: "Produktidee: ", name: "Produktidee" } } as const;

/**
 * „→ Aufgabe / Bug / Produktidee“: legt über die bestehende Aufgaben-Logik eine Aufgabe an (Recht „Aufgaben“ nötig). Titel und
 * Link zum Gespräch kommen mit, KEINE Personendaten aus der Mail (docs/SEITEN.md).
 */
export async function alsAufgabe(z: Zugriff, id: string, art: keyof typeof ARTEN, titel: string, zustaendigId: string | null): Promise<{ aufgabeId: string; nummer: number }> {
  schreibenPruefen(z);
  pruefe(z, "aufgaben", "schreiben");
  const g = await gespraechZugang(z, id);
  const t = titel.trim();
  if (!t) throw new Eingabefehler("Die Aufgabe braucht einen Titel.");
  const neu = await aufgabeAnlegen(z, { titel: `${ARTEN[art].vorsatz}${t}`, beschreibung: `Aus dem Postfach: /postfach?gespraech=${g.id}`, zustaendigId, prio: art === "bug" && g.prio === "hoch" ? "hoch" : undefined });
  await db().update(aufgabe).set({ quelle: "postfach", quelleId: g.id }).where(eq(aufgabe.id, neu.id));
  const verknuepft: Verknuepfung[] = [...g.verknuepftJson, { art, id: neu.id, nummer: neu.nummer }];
  await db().update(postfachGespraech).set({ verknuepftJson: verknuepft, geaendertAm: new Date() }).where(eq(postfachGespraech.id, g.id));
  await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "intern", intern: true, autorId: z.konto.id, von: z.konto.name, text: `${ARTEN[art].name} PRE-${neu.nummer} angelegt.` });
  return { aufgabeId: neu.id, nummer: neu.nummer };
}

/** „Eskalieren an Alex“: zuständig = Owner, Priorität Hoch, Notiz, Benachrichtigung */
export async function eskalieren(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const g = await gespraechZugang(z, id);
  const [owner] = await db().select({ id: konto.id }).from(konto).innerJoin(rolle, eq(rolle.id, konto.rolleId)).where(and(eq(rolle.schluessel, "owner"), eq(konto.status, "aktiv"))).limit(1);
  if (!owner) throw new Eingabefehler("Es gibt keinen aktiven Owner.");
  await felderSetzen(z, g, { zustId: owner.id, prio: "hoch" });
  await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "intern", intern: true, autorId: z.konto.id, von: z.konto.name, text: "An Alex eskaliert. Priorität auf Hoch gesetzt." });
}


/** Mails in Stalwart löschen (nur Nachrichten mit `jmapId` und Adresse mit eigenem Postfach). Klappt das nicht, wird im HQ nichts gelöscht. */
async function mailsImPostfachLoeschen(nachrichten: { jmapId: string | null; adresseId: string | null }[]): Promise<void> {
  const je: Map<string, string[]> = new Map();
  for (const n of nachrichten) if (n.jmapId && n.adresseId) je.set(n.adresseId, [...(je.get(n.adresseId) ?? []), n.jmapId]);
  if (je.size === 0) return;
  if (!stalwartEingerichtet()) throw new Eingabefehler("Der Mail-Server ist nicht verbunden. Es wurde nichts gelöscht.");
  for (const [adresseId, ids] of je) {
    const [a] = await db().select({ stalwartId: postfachAdresse.stalwartId }).from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
    if (!a?.stalwartId) continue;
    try {
      await mailsLoeschen(a.stalwartId, ids);
    } catch (f) {
      if (f instanceof StalwartFehler) throw new Eingabefehler(`Stalwart: ${f.message} Es wurde nichts gelöscht.`);
      throw f;
    }
  }
}

/** Eine einzelne Nachricht löschen (im HQ und im Postfach). War es die letzte, verschwindet auch das Gespräch. Unwiderruflich. */
export async function nachrichtLoeschen(z: Zugriff, nachrichtId: string): Promise<{ gespraechGeloescht: boolean }> {
  schreibenPruefen(z);
  const [n] = await db().select().from(postfachNachricht).where(eq(postfachNachricht.id, nachrichtId));
  if (!n) throw new Eingabefehler("Diese Nachricht gibt es nicht mehr.");
  const g = await gespraechZugang(z, n.gespraechId);
  await mailsImPostfachLoeschen([n]);
  await db().delete(postfachNachricht).where(eq(postfachNachricht.id, n.id));
  const [rest] = await db().select({ id: postfachNachricht.id }).from(postfachNachricht).where(eq(postfachNachricht.gespraechId, g.id)).limit(1);
  if (!rest) await db().delete(postfachGespraech).where(eq(postfachGespraech.id, g.id));
  await protokolliere(z.akteur, n.intern ? "Interne Notiz gelöscht" : "Mail gelöscht", g.betreff.slice(0, 80), "postfach");
  return { gespraechGeloescht: !rest };
}

/** Ein ganzes Gespräch mit allen Mails löschen (im HQ und im Postfach). Unwiderruflich. */
export async function gespraechLoeschen(z: Zugriff, id: string): Promise<void> {
  schreibenPruefen(z);
  const g = await gespraechZugang(z, id);
  const nachrichten = await db().select().from(postfachNachricht).where(eq(postfachNachricht.gespraechId, g.id));
  await mailsImPostfachLoeschen(nachrichten);
  await db().delete(postfachGespraech).where(eq(postfachGespraech.id, g.id)); // Nachrichten gehen mit
  await protokolliere(z.akteur, `Gespräch gelöscht (${nachrichten.length} Nachricht${nachrichten.length === 1 ? "" : "en"})`, g.betreff.slice(0, 80), "postfach");
}
