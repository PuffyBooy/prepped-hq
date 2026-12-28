import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, protokoll, rolle, teamSitzung } from "@/lib/db/schema";
import { pruefe, type Zugriff } from "@/lib/rechte";

/** Lese-Abfragen für Team & Zugänge. Jede prüft das Recht selbst (Lesen reicht). */

export async function mitgliederLesen(z: Zugriff) {
  pruefe(z, "team", "lesen");
  return db()
    .select({
      id: konto.id, name: konto.name, email: konto.email, farbe: konto.farbe, status: konto.status, bis: konto.bis, gesperrtBis: konto.gesperrtBis,
      geraete: sql<number>`(select count(*)::int from ${teamSitzung} where ${teamSitzung.userId} = ${konto.id})`,
      zfa: konto.twoFactorEnabled, bereiche: konto.bereiche, rolleId: konto.rolleId, rolleName: rolle.name, rolleSchluessel: rolle.schluessel,
      erklaerungFassung: konto.erklaerungFassung, erklaerungAm: konto.erklaerungAm, socialSelbstFreigeben: konto.socialSelbstFreigeben,
      zuletzt: sql<Date | null>`(select max(${teamSitzung.updatedAt}) from ${teamSitzung} where ${teamSitzung.userId} = ${konto.id})`,
      passkeys: sql<number>`(select count(*)::int from passkey where passkey.konto_id = ${konto.id})`,
    })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .orderBy(konto.createdAt);
}

/** Sitzungen: Team-Recht sieht alle, sonst nur die eigenen (jede Person sieht und beendet ihre eigenen Geräte) */
export async function sitzungenLesen(z: Zugriff) {
  const alle = z.istOwner || (z.lage.rechte.team === "voll" || z.lage.rechte.team === "lesen");
  const bedingung = alle ? undefined : eq(teamSitzung.userId, z.konto.id);
  return db()
    .select({
      id: teamSitzung.id, kontoId: teamSitzung.userId, kontoName: konto.name, geraet: teamSitzung.userAgent,
      ort: teamSitzung.ipAddress, zuletzt: teamSitzung.updatedAt, laeuftAb: teamSitzung.expiresAt,
    })
    .from(teamSitzung)
    .innerJoin(konto, eq(teamSitzung.userId, konto.id))
    .where(bedingung)
    .orderBy(desc(teamSitzung.updatedAt));
}

export async function protokollLesen(z: Zugriff, filter: { suche?: string; art?: string }, grenze = 200) {
  pruefe(z, "team", "lesen");
  const bedingungen = [];
  if (filter.art) bedingungen.push(eq(protokoll.art, filter.art));
  if (filter.suche) {
    const muster = `%${filter.suche.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    bedingungen.push(or(ilike(protokoll.was, muster), ilike(protokoll.ziel, muster), ilike(protokoll.werName, muster)));
  }
  return db()
    .select({ id: protokoll.id, zeit: protokoll.zeit, werName: protokoll.werName, was: protokoll.was, ziel: protokoll.ziel, art: protokoll.art })
    .from(protokoll)
    .where(bedingungen.length ? and(...bedingungen) : undefined)
    .orderBy(desc(protokoll.zeit))
    .limit(grenze);
}
