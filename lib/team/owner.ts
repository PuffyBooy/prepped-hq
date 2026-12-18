import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { mitgliedschaftenFuerRolle } from "@/lib/chat/standard";
import { anmeldeweg, konto } from "@/lib/db/schema";
import { protokolliere, SYSTEM } from "@/lib/protokoll";
import { rolleIdVon } from "@/lib/rechte";
import { MIN_PASSWORT } from "@/lib/team-schemas";
import { Eingabefehler, OWNER_FARBE } from "./fehler";

/** Erster Owner (Skript `npm run owner:erstellen`). Gibt es schon einen Owner, wird nichts angelegt. */
export async function ownerErstellen(eingabe: { mail: string; name: string; passwort: string }): Promise<{ kontoId: string }> {
  const mail = eingabe.mail.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Eingabefehler("Bitte eine gültige E-Mail-Adresse angeben.");
  if (eingabe.name.trim().length < 2) throw new Eingabefehler("Bitte einen Namen angeben.");
  if (eingabe.passwort.length < MIN_PASSWORT) throw new Eingabefehler(`Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`);
  const ownerId = await rolleIdVon("owner");
  if (!ownerId) throw new Error("Die Rolle Owner fehlt. Zuerst `npm run db:migrate` ausführen.");
  const [schon] = await db().select({ id: konto.id }).from(konto).where(eq(konto.rolleId, ownerId));
  if (schon) throw new Eingabefehler("Es gibt schon einen Owner. Weitere Personen lädt der Owner im HQ ein.");
  const passwortHash = await hashPassword(eingabe.passwort);
  const neu = await db().transaction(async (tx) => {
    const [k] = await tx
      .insert(konto)
      .values({ name: eingabe.name.trim(), email: mail, emailVerified: true, rolleId: ownerId, farbe: OWNER_FARBE })
      .returning({ id: konto.id });
    if (!k) throw new Error("Konto wurde nicht angelegt.");
    await tx.insert(anmeldeweg).values({ accountId: k.id, providerId: "credential", userId: k.id, password: passwortHash });
    return k;
  });
  // Chat: der Owner ist von Anfang an in #general und #announcements
  await mitgliedschaftenFuerRolle(db() as never, neu.id, "owner");
  await protokolliere(SYSTEM, "Owner-Konto angelegt (Skript)", mail, "konto");
  return { kontoId: neu.id };
}
