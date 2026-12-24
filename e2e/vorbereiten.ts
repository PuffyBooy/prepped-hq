import { ERKLAERUNG_FASSUNG } from "../lib/erklaerung";
import { hashPassword } from "better-auth/crypto";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, schliesseDb } from "../lib/db";
import { anmeldeweg, konto, rolle } from "../lib/db/schema";
import { mitgliedschaftenFuerRolle, standardKanaeleSicherstellen } from "../lib/chat/standard";
import { rollenSicherstellen } from "../lib/rollen-seed";
import { eq } from "drizzle-orm";

/**
 * Setzt die Datenbank für die Browser-Tests zurück und legt zwei Konten an: Alex (Owner) und Jonas (Entwicklung).
 * Mia und Sarah entstehen im Test selbst über eine Einladung (das ist ja gerade das Szenario aus „Fertig, wenn“).
 * Passwörter sind zufällig und werden nur im Speicher an die Tests gegeben.
 */
export async function vorbereiten(): Promise<{ alexPasswort: string; jonasPasswort: string }> {
  await db().execute(sql`truncate table aufgabe_gesehen, aufgabe_kommentar, aufgabe, projekt, nachricht_reaktion, gespeichert, anhang, nachricht, kanal_mitglied, kanal, benachrichtigung, protokoll, zugang, einladung, bestaetigung, bremse, passkey, zweiter_faktor, anmeldeweg, team_sitzung, konto, rolle_recht, rolle restart identity cascade`);
  await db().execute(sql`delete from job`);
  await db().execute(sql`delete from einstellung where schluessel = 'zfa_pflicht'`);
  await rollenSicherstellen(db() as never);
  await standardKanaeleSicherstellen(db() as never);
  const alexPasswort = randomBytes(12).toString("base64url");
  const jonasPasswort = randomBytes(12).toString("base64url");
  for (const [name, mail, schluessel, pw] of [
    ["Alex Hoebe", "alex@prepped.at", "owner", alexPasswort],
    ["Jonas Leitner", "jonas@prepped.at", "entwicklung", jonasPasswort],
  ] as const) {
    const [r] = await db().select({ id: rolle.id }).from(rolle).where(eq(rolle.schluessel, schluessel));
    const [k] = await db().insert(konto).values({ name, email: mail, emailVerified: true, rolleId: r?.id, erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: new Date() }).returning({ id: konto.id });
    if (k) {
      await db().insert(anmeldeweg).values({ accountId: k.id, providerId: "credential", userId: k.id, password: await hashPassword(pw) });
      await mitgliedschaftenFuerRolle(db() as never, k.id, schluessel);
    }
  }
  await schliesseDb();
  return { alexPasswort, jonasPasswort };
}
