import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, rolle } from "@/lib/db/schema";
import { zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { rollenSicherstellen } from "@/lib/rollen-seed";
import { eq } from "drizzle-orm";

/**
 * Hilfen für Tests mit echter Datenbank (DATABASE_URL, Postgres 17). Ohne Datenbank werden diese Tests übersprungen
 * (`describe.skipIf(!datenbankDa)`), damit `npm test` auch ohne Docker läuft; in GitHub Actions gibt es die Datenbank.
 * Alle Daten sind erfunden (Team aus entwurf/BRIEF.md), nie echte Personen.
 */

export const datenbankDa = Boolean(process.env.DATABASE_URL);

/** Leert alle Tabellen der Etappe 1 und legt die festen Rollen neu an */
export async function datenbankZuruecksetzen(): Promise<void> {
  await db().execute(sql`truncate table benachrichtigung, protokoll, zugang, einladung, bestaetigung, bremse, passkey, zweiter_faktor, anmeldeweg, team_sitzung, konto, rolle_recht, rolle restart identity cascade`);
  await db().execute(sql`delete from job`);
  await db().execute(sql`delete from einstellung where schluessel = 'zfa_pflicht'`);
  // gleiches Muster wie scripts/migrate.ts
  await rollenSicherstellen(db() as never);
}

export async function rolleId(schluessel: string): Promise<string> {
  const [r] = await db().select({ id: rolle.id }).from(rolle).where(eq(rolle.schluessel, schluessel));
  if (!r) throw new Error(`Rolle ${schluessel} fehlt`);
  return r.id;
}

export async function kontoAnlegen(name: string, mail: string, rolleSchluessel: string, extra: Partial<typeof konto.$inferInsert> = {}): Promise<string> {
  const [k] = await db()
    .insert(konto)
    .values({ name, email: mail, emailVerified: true, rolleId: await rolleId(rolleSchluessel), ...extra })
    .returning({ id: konto.id });
  if (!k) throw new Error("Konto nicht angelegt");
  return k.id;
}

export async function zugriffVon(kontoId: string): Promise<Zugriff> {
  const z = await zugriffFuerKonto(kontoId);
  if (!z) throw new Error("Kein Zugriff für dieses Konto");
  return z;
}

/** Das Team aus entwurf/BRIEF.md: Alex (Owner), Mia (Social), Jonas (Entwicklung), Lena (Support), Sarah (Extern bis 31.1.2027) */
export async function teamAnlegen() {
  const alex = await kontoAnlegen("Alex Hoebe", "alex@prepped.at", "owner");
  const mia = await kontoAnlegen("Mia Berger", "mia@prepped.at", "social");
  const jonas = await kontoAnlegen("Jonas Leitner", "jonas@prepped.at", "entwicklung");
  const lena = await kontoAnlegen("Lena Kraus", "lena@prepped.at", "support");
  const sarah = await kontoAnlegen("Sarah Wimmer", "sarah@example.at", "extern", { bis: new Date("2027-01-31T22:59:59Z") });
  return { alex, mia, jonas, lena, sarah };
}
