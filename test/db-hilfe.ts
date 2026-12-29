import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, rolle, rolleRecht } from "@/lib/db/schema";
import { zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { mitgliedschaftenFuerRolle, standardKanaeleSicherstellen } from "@/lib/chat/standard";
import { rollenSicherstellen } from "@/lib/rollen-seed";
import { and, eq } from "drizzle-orm";

/**
 * Hilfen für Tests mit echter Datenbank (DATABASE_URL, Postgres 17). Ohne Datenbank werden diese Tests übersprungen
 * (`describe.skipIf(!datenbankDa)`), damit `npm test` auch ohne Docker läuft; in GitHub Actions gibt es die Datenbank.
 * Alle Daten sind erfunden (Team aus entwurf/BRIEF.md), nie echte Personen.
 */

export const datenbankDa = Boolean(process.env.DATABASE_URL);

/** Leert alle Tabellen der Etappe 1 und legt die festen Rollen neu an */
export async function datenbankZuruecksetzen(): Promise<void> {
  await db().execute(sql`truncate table youtube_verbindung, ki_aktion, ki_token, ki_code, ki_verbindung, ki_client, ki_person, ki_recht, wochenbericht, release_notiz, wissen_favorit, wissen_kommentar, wissen_version, wissen_seite, marke_vorlage, marke_datei, social_datei, social_kommentar, social_idee_stimme, social_idee, social_kanal_post, social_buffer_post, social_post, wunsch, roadmap_thema_aufgabe, roadmap_thema, schule_anfrage_entscheidung, schule_verlauf, schule_kontakt, meldung_bearbeitung, dsgvo_frist, notfall_einsicht, prepped_alarm, zahlen_grenze, kennzahl_speicher, postfach_einrichtung, postfach_signatur, postfach_nachricht, postfach_gespraech, postfach_zugriff, postfach_adresse, antwort_vorlage, google_loeschung, google_verbindung, termin_erinnerung, termin_teilnehmer, termin, frist_erinnerung, foerderung, frist, aufgabe_gesehen, aufgabe_kommentar, aufgabe, projekt, nachricht_reaktion, gespeichert, anhang, nachricht, kanal_mitglied, kanal, benachrichtigung, protokoll, zugang, einladung, bestaetigung, bremse, passkey, zweiter_faktor, anmeldeweg, team_sitzung, konto, rolle_recht, rolle restart identity cascade`);
  await db().execute(sql`delete from job`);
  await db().execute(sql`delete from einstellung where schluessel in ('zfa_pflicht', 'stoerung_entwurf', 'bericht_einstellungen', 'releases_stand', 'ki_wer', 'ki_erlaubt', 'social_zahlen_buffer')`);
  // gleiches Muster wie scripts/migrate.ts
  await rollenSicherstellen(db() as never);
  await standardKanaeleSicherstellen(db() as never);
}

/**
 * Alex gibt der Rolle „Extern“ das Recht „Chat“ (Standard ist „keins“, docs/ARCHITEKTUR.md). Erst damit können Externe
 * Kanäle sehen, in die sie eingeladen wurden. Nach `datenbankZuruecksetzen()` ist es wieder „keins“.
 */
export async function externChatErlauben(stufe: "lesen" | "voll" = "voll"): Promise<void> {
  const id = await rolleId("extern");
  await db().update(rolleRecht).set({ stufe }).where(and(eq(rolleRecht.rolleId, id), eq(rolleRecht.bereich, "chat")));
}

export async function rolleId(schluessel: string): Promise<string> {
  const [r] = await db().select({ id: rolle.id }).from(rolle).where(eq(rolle.schluessel, schluessel));
  if (!r) throw new Error(`Rolle ${schluessel} fehlt`);
  return r.id;
}

export async function kontoAnlegen(name: string, mail: string, rolleSchluessel: string, extra: Partial<typeof konto.$inferInsert> = {}): Promise<string> {
  const [k] = await db()
    .insert(konto)
    .values({ name, email: mail, emailVerified: true, rolleId: await rolleId(rolleSchluessel), erklaerungFassung: ERKLAERUNG_FASSUNG, erklaerungAm: new Date(), ...extra })
    .returning({ id: konto.id });
  if (!k) throw new Error("Konto nicht angelegt");
  // wie beim Anlegen über die Einladung: Start-Kanäle (Externe nicht)
  await mitgliedschaftenFuerRolle(db() as never, k.id, rolleSchluessel);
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
