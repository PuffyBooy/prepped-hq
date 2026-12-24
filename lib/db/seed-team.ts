import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { hashPassword } from "better-auth/crypto";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { anmeldeweg, konto, protokoll, rolle, zugang } from "./schema";
import { TEAM_BEISPIEL } from "./seed-daten";

/**
 * Beispiel-Team aus entwurf/BRIEF.md (Alex, Mia, Jonas, Lena, Sarah), erfundene Adressen, nie echte Personen.
 * Passwörter stehen nirgends in einer Datei: Jedes Konto bekommt ein zufälliges, das einmal ausgegeben wird.
 * Läuft nur beim Entwickeln und in Tests (siehe scripts/seed.ts), nie auf dem Live-Server.
 */

const ROLLE_SCHLUESSEL: Record<string, string> = {
  Owner: "owner", "Social Media": "social", Entwicklung: "entwicklung", Support: "support", Extern: "extern",
};
const MAILS: Record<string, string> = {
  "Alex Hoebe": "alex@prepped.at", "Mia Berger": "mia@prepped.at", "Jonas Leitner": "jonas@prepped.at",
  "Lena Kraus": "lena@prepped.at", "Sarah Wimmer": "sarah@example.at",
};

/** Zugänge wie im Entwurf (Team.dc.html): Dienst, Beschreibung, Besitzer:in, Stufen je Person, wo man ihn entzieht */
const ZUGAENGE: { dienst: string; beschreibung: string; besitzer: string; stufen: Record<string, string>; wo: string }[] = [
  { dienst: "Buffer", beschreibung: "Team-Plan, plant alle Posts", besitzer: "Alex Hoebe", stufen: { "Alex Hoebe": "Admin", "Mia Berger": "Admin" }, wo: "Buffer › Team › Mitglied entfernen" },
  { dienst: "Canva", beschreibung: "Team „Prepped Marke“", besitzer: "Mia Berger", stufen: { "Alex Hoebe": "Admin", "Mia Berger": "Admin", "Sarah Wimmer": "Bearbeiten" }, wo: "Canva › Personen › Aus Team entfernen" },
  { dienst: "GitHub", beschreibung: "PuffyBooy/Prepped", besitzer: "Alex Hoebe", stufen: { "Alex Hoebe": "Admin", "Jonas Leitner": "Admin" }, wo: "Repo › Settings › Collaborators" },
  { dienst: "Sentry", beschreibung: "Fehler und Uptime von prepped.at", besitzer: "Jonas Leitner", stufen: { "Alex Hoebe": "Admin", "Jonas Leitner": "Admin", "Lena Kraus": "Lesen" }, wo: "Sentry › Members › Remove" },
];

export async function teamSeed(db: PostgresJsDatabase<Record<string, unknown>>): Promise<{ angelegt: { name: string; mail: string; passwort: string }[] }> {
  const angelegt: { name: string; mail: string; passwort: string }[] = [];
  const rollen = new Map((await db.select({ id: rolle.id, s: rolle.schluessel }).from(rolle)).map((r) => [r.s, r.id]));
  const ids = new Map<string, string>();

  for (const p of TEAM_BEISPIEL) {
    const mail = MAILS[p.name];
    const rolleId = rollen.get(ROLLE_SCHLUESSEL[p.rolle] ?? "");
    if (!mail || !rolleId) continue;
    const [da] = await db.select({ id: konto.id }).from(konto).where(eq(konto.email, mail));
    if (da) {
      ids.set(p.name, da.id);
      continue;
    }
    const passwort = randomBytes(12).toString("base64url");
    const [k] = await db
      .insert(konto)
      .values({
        name: p.name, email: mail, emailVerified: true, rolleId, farbe: p.farbe, erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: new Date(),
        // Sarah (extern) bis 31.1.2027, Ende des Tages in Wiener Zeit (= 22:59:59 UTC)
        bis: p.rolle === "Extern" ? new Date("2027-01-31T22:59:59Z") : null,
        bereiche: p.rolle === "Extern" ? ["social", "marke"] : null,
      })
      .returning({ id: konto.id });
    if (!k) continue;
    await db.insert(anmeldeweg).values({ accountId: k.id, providerId: "credential", userId: k.id, password: await hashPassword(passwort) });
    ids.set(p.name, k.id);
    angelegt.push({ name: p.name, mail, passwort });
  }

  const [anzahl] = await db.select({ id: zugang.id }).from(zugang).limit(1);
  if (!anzahl) {
    for (const z of ZUGAENGE) {
      for (const [person, stufe] of Object.entries(z.stufen)) {
        const kontoId = ids.get(person);
        if (!kontoId) continue;
        await db.insert(zugang).values({
          dienst: z.dienst, beschreibung: z.beschreibung, kontoId, besitzerId: ids.get(z.besitzer) ?? null, rolleDort: stufe,
          verwaltetIn: z.wo, geprueftAm: new Date("2026-12-01T10:00:00Z"), bis: person === "Sarah Wimmer" ? new Date("2027-01-31T22:59:59Z") : null,
        });
      }
    }
    await db.insert(protokoll).values({ werName: "System", was: "Beispiel-Team eingespielt (Seed)", ziel: "Entwicklung", art: "system" });
  }
  return { angelegt };
}
