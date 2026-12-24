import { hashPassword } from "better-auth/crypto";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { mitgliedschaftenFuerRolle } from "@/lib/chat/standard";
import { anmeldeweg, einladung, konto, rolle } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { ersteFehlermeldung, kontoAusEinladung } from "@/lib/team-schemas";
import { tokenHash } from "@/lib/token";
import { einrichtungAusfuehren } from "./einrichtung";
import { adresseAnlegen } from "@/lib/postfach/adressen";
import { zugriffFuerKonto } from "@/lib/rechte";
import { AVATAR_FARBEN, Eingabefehler } from "./fehler";

/** Konto aus einer Einladung anlegen. Das Passwort wird mit dem Verfahren von better-auth gehasht (scrypt). */
export async function kontoAusEinladungAnlegen(roh: unknown): Promise<{ kontoId: string; name: string; mail: string }> {
  const p = kontoAusEinladung.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const eingabe = p.data;
  const [e] = await db()
    .select({ id: einladung.id, mail: einladung.mail, rolleId: einladung.rolleId, bereiche: einladung.bereiche, bis: einladung.bis, eingeladenVon: einladung.eingeladenVon, postfachLokal: einladung.postfachLokal, einrichtung: einladung.einrichtung })
    .from(einladung)
    .where(and(eq(einladung.tokenHash, tokenHash(eingabe.token)), isNull(einladung.angenommenAm), gt(einladung.gueltigBis, new Date())));
  if (!e) throw new Eingabefehler("Diese Einladung ist abgelaufen oder wurde schon benutzt. Bitte frag nach einer neuen.");

  const passwortHash = await hashPassword(eingabe.passwort);
  const [anzahl] = await db().select({ n: count() }).from(konto);
  const farbe = AVATAR_FARBEN[(anzahl?.n ?? 0) % AVATAR_FARBEN.length] ?? AVATAR_FARBEN[0];

  let kontoId = "";
  try {
    await db().transaction(async (tx) => {
      // Zuerst die Einladung als benutzt markieren: zwei gleichzeitige Klicks legen nur ein Konto an
      const [belegt] = await tx
        .update(einladung)
        .set({ angenommenAm: new Date() })
        .where(and(eq(einladung.id, e.id), isNull(einladung.angenommenAm)))
        .returning({ id: einladung.id });
      if (!belegt) throw new Eingabefehler("Diese Einladung wurde schon benutzt.");
      const [k] = await tx
        .insert(konto)
        .values({ name: eingabe.name, email: e.mail, emailVerified: true, rolleId: e.rolleId, bereiche: e.bereiche?.length ? e.bereiche : null, bis: e.bis, farbe })
        .returning({ id: konto.id });
      if (!k) throw new Error("Konto wurde nicht angelegt.");
      kontoId = k.id;
      await tx.insert(anmeldeweg).values({ accountId: k.id, providerId: "credential", userId: k.id, password: passwortHash });
    });
  } catch (fehler) {
    if (fehler instanceof Eingabefehler) throw fehler;
    const text = fehler instanceof Error ? `${fehler.message} ${String((fehler as { cause?: unknown }).cause ?? "")}` : "";
    if (/unique|duplicate/i.test(text)) throw new Eingabefehler("Zu dieser Adresse gibt es schon ein Konto.");
    throw fehler;
  }
  await protokolliere({ id: kontoId, name: eingabe.name }, "Konto über Einladung angelegt", e.mail, "konto");
  // Chat: neue Person kommt in die Start-Kanäle (Externe nicht, sie werden gezielt in Kanäle eingeladen)
  const [rolleZeile] = e.rolleId ? await db().select({ schluessel: rolle.schluessel }).from(rolle).where(eq(rolle.id, e.rolleId)) : [];
  await mitgliedschaftenFuerRolle(db() as never, kontoId, rolleZeile?.schluessel ?? null);
  // Wer eingeladen hat, erfährt, dass die Einladung angenommen wurde
  if (e.eingeladenVon) await benachrichtige(e.eingeladenVon, { art: "einladung", text: `${eingabe.name} hat die Einladung angenommen.`, link: "/team" });
  // Gewünschte Adresse @prepped.at jetzt anlegen (mit den Rechten der einladenden Person). Klappt das nicht, bleibt das Konto
  // bestehen und die einladende Person bekommt einen Hinweis: Adresse dann unter Postfach › Adressen von Hand anlegen.
  if (e.postfachLokal && e.eingeladenVon) {
    try {
      const einlader = await zugriffFuerKonto(e.eingeladenVon, new Date(), { ohneErklaerung: true });
      if (!einlader) throw new Error("Die einladende Person hat keinen Zugang mehr.");
      await adresseAnlegen(einlader, { lokal: e.postfachLokal, art: "persoenlich", personIds: [kontoId] });
    } catch (f) {
      const grund = f instanceof Error ? f.message : "unbekannter Fehler";
      await benachrichtige(e.eingeladenVon, { art: "postfach", text: `Die Adresse ${e.postfachLokal}@prepped.at für ${eingabe.name} konnte nicht angelegt werden: ${grund}`, link: "/postfach" });
    }
  }
  // Einrichtung (GitHub-Einladung, Start-Aufgabe): ein Fehler hier darf das neue Konto nie gefährden
  try {
    await einrichtungAusfuehren({ kontoId, name: eingabe.name, einladerId: e.eingeladenVon, einrichtung: e.einrichtung });
  } catch {
    /* einrichtungAusfuehren meldet Einzelfehler selbst; hier nur das Unerwartete schlucken */
  }
  return { kontoId, name: eingabe.name, mail: e.mail };
}
