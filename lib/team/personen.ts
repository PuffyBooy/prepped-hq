import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, passkey, rolle, teamSitzung, zweiterFaktor } from "@/lib/db/schema";
import { linkAbfangen } from "@/lib/auth";
import { passwortLink, passwortVergessenMail } from "@/lib/konto-mails";
import { protokolliere } from "@/lib/protokoll";
import { nurOwner, pruefe, type Zugriff } from "@/lib/rechte";
import { datumZuEndeDesTages } from "@/lib/team-schemas";
import { z as zod } from "zod";
import { Eingabefehler } from "./fehler";

/**
 * Personen verwalten (Team & Zugänge, Panel einer Person): Name und Anmelde-Mail ändern, vorübergehend sperren, Passwort-Link
 * erzeugen, Geräte abmelden, zweiten Faktor zurücksetzen. Alles braucht das Recht „Team“ (voll), nie am eigenen Konto und nie am
 * Owner, Admins nur der Owner (wie lib/team/konten.ts). Jede Aktion steht im Protokoll.
 */

type Ziel = { id: string; name: string; email: string; status: string; rolleSchluessel: string | null; zfa: boolean };

async function ziel(kontoId: string): Promise<Ziel> {
  const [k] = await db()
    .select({ id: konto.id, name: konto.name, email: konto.email, status: konto.status, rolleSchluessel: rolle.schluessel, zfa: konto.twoFactorEnabled })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(eq(konto.id, kontoId));
  if (!k) throw new Eingabefehler("Dieses Konto gibt es nicht.");
  return k;
}

function verwaltbar(z: Zugriff, k: Ziel): void {
  if (k.id === z.konto.id) throw new Eingabefehler("Das eigene Konto kann man hier nicht ändern. Nutze „Mein Konto“.");
  if (k.rolleSchluessel === "owner") throw new Eingabefehler("Das Owner-Konto kann man hier nicht ändern.");
  if (k.rolleSchluessel === "admin") nurOwner(z);
}

async function vorbereiten(z: Zugriff, kontoId: string): Promise<Ziel> {
  pruefe(z, "team", "schreiben");
  const k = await ziel(kontoId);
  verwaltbar(z, k);
  return k;
}

const bearbeiten = zod.object({
  kontoId: zod.string().uuid(),
  name: zod.string().trim().min(2, "Bitte einen Namen angeben.").max(80),
  email: zod.string().trim().toLowerCase().email("Bitte eine gültige Mail-Adresse angeben.").max(200),
});

/** Name und Anmelde-Mail ändern. Die Person meldet sich danach mit der neuen Mail an; Passwort und Geräte bleiben. */
export async function personBearbeiten(z: Zugriff, roh: unknown): Promise<void> {
  const p = bearbeiten.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const k = await vorbereiten(z, p.data.kontoId);
  if (p.data.name === k.name && p.data.email === k.email) return;
  const [da] = await db().select({ id: konto.id }).from(konto).where(and(eq(konto.email, p.data.email), ne(konto.id, k.id)));
  if (da) throw new Eingabefehler("Zu dieser Mail-Adresse gibt es schon ein Konto.");
  await db().update(konto).set({ name: p.data.name, email: p.data.email, updatedAt: new Date() }).where(eq(konto.id, k.id));
  const was = [p.data.name !== k.name ? `Name: ${k.name} → ${p.data.name}` : null, p.data.email !== k.email ? `Mail: ${k.email} → ${p.data.email}` : null].filter(Boolean).join(", ");
  await protokolliere(z.akteur, `Person bearbeitet (${was})`, `${p.data.name} (${p.data.email})`, "konto");
}

/** Vorübergehend sperren: bis Ende des Tages `bis` (JJJJ-MM-TT), ohne Datum unbefristet. Beendet alle Sitzungen sofort. */
export async function personSperren(z: Zugriff, kontoId: string, bis: string | null): Promise<void> {
  const k = await vorbereiten(z, kontoId);
  let gesperrtBis: Date | null = null;
  if (bis) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bis)) throw new Eingabefehler("Bitte ein Datum angeben.");
    gesperrtBis = datumZuEndeDesTages(bis);
    if (gesperrtBis.getTime() < Date.now()) throw new Eingabefehler("Das Datum liegt in der Vergangenheit.");
  }
  await db().update(konto).set({ status: "gesperrt", gesperrtBis, updatedAt: new Date() }).where(eq(konto.id, k.id));
  await db().delete(teamSitzung).where(eq(teamSitzung.userId, k.id));
  await protokolliere(z.akteur, gesperrtBis ? `Vorübergehend gesperrt bis ${bis}` : "Gesperrt", `${k.name} (${k.email})`, "konto");
}

/** Alle Geräte der Person abmelden */
export async function personAbmelden(z: Zugriff, kontoId: string): Promise<{ geraete: number }> {
  const k = await vorbereiten(z, kontoId);
  const weg = await db().delete(teamSitzung).where(eq(teamSitzung.userId, k.id)).returning({ id: teamSitzung.id });
  await protokolliere(z.akteur, `Auf allen Geräten abgemeldet (${weg.length})`, `${k.name} (${k.email})`, "sicherheit");
  return { geraete: weg.length };
}

/** Zweiten Faktor zurücksetzen: Authenticator-App, Ersatzcodes und Passkeys der Person werden gelöscht. Danach meldet sie sich nur mit Passwort an und richtet 2FA neu ein. */
export async function personZfaZuruecksetzen(z: Zugriff, kontoId: string): Promise<void> {
  const k = await vorbereiten(z, kontoId);
  await db().transaction(async (tx) => {
    await tx.delete(zweiterFaktor).where(eq(zweiterFaktor.userId, k.id));
    await tx.delete(passkey).where(eq(passkey.userId, k.id));
    await tx.update(konto).set({ twoFactorEnabled: false, updatedAt: new Date() }).where(eq(konto.id, k.id));
  });
  await db().delete(teamSitzung).where(eq(teamSitzung.userId, k.id));
  await protokolliere(z.akteur, "Zweiter Faktor und Passkeys zurückgesetzt (Geräte abgemeldet)", `${k.name} (${k.email})`, "sicherheit");
}

/**
 * Passwort zurücksetzen: erzeugt einen Link (30 Minuten, einmal), der dem Menschen im HQ gezeigt wird. Mit `mailen` geht er zusätzlich
 * per Mail an die Person. Der Link ist ein Geheimnis: Er kommt nie in eine KI-Antwort und nie ins Protokoll.
 */
export async function passwortLinkErzeugen(z: Zugriff, kontoId: string, mailen: boolean): Promise<{ link: string; mailGesendet: boolean; minuten: number }> {
  const k = await vorbereiten(z, kontoId);
  if (k.status !== "aktiv") throw new Eingabefehler("Das Konto ist gesperrt. Gib es zuerst frei.");
  const token = await linkAbfangen(k.id, k.email);
  if (!token) throw new Eingabefehler("Der Link konnte nicht erzeugt werden. Bitte versuche es noch einmal.");
  const link = passwortLink(token);
  let mailGesendet = false;
  if (mailen) mailGesendet = (await passwortVergessenMail(k.email, link)).gesendet;
  await protokolliere(z.akteur, mailen ? `Passwort-Link erzeugt und per Mail gesendet${mailGesendet ? "" : " (Mail nicht verschickt)"}` : "Passwort-Link erzeugt", `${k.name} (${k.email})`, "sicherheit");
  return { link, mailGesendet, minuten: 30 };
}

const selbstFreigeben = zod.object({ kontoId: zod.string().uuid(), an: zod.boolean() });

/**
 * Nur der Owner: erlaubt einer Person, Social-Posts selbst freizugeben. Ihre Posts gehen dann ohne weiteren Schritt an Buffer oder YouTube
 * (lib/social/zugriff.ts). Die Person braucht dafür weiter das Recht „Social Media“ (voll). Externe können es nie nutzen.
 */
export async function socialSelbstFreigebenSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const p = selbstFreigeben.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  const k = await vorbereiten(z, p.data.kontoId);
  if (k.rolleSchluessel === "extern") throw new Eingabefehler("Externe Konten können keine Posts freigeben.");
  await db().update(konto).set({ socialSelbstFreigeben: p.data.an, updatedAt: new Date() }).where(eq(konto.id, k.id));
  await protokolliere(z.akteur, p.data.an ? "Social: darf selbst freigeben und posten" : "Social: Selbst-Freigabe entzogen", `${k.name} (${k.email})`, "konto");
}
