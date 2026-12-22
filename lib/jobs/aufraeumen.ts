import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { dateienLoeschen } from "@/lib/chat/dateien-platte";
import { bestaetigung, bremse, konto, markeDatei, protokoll, teamSitzung } from "@/lib/db/schema";
import { kiAufraeumen } from "@/lib/ki/aufraeumen";
import { altesLoeschen } from "@/lib/postfach/eingang";
import { videoDateiFaellig } from "@/lib/social-regeln";
import { PROTOKOLL_TAGE, protokolliere, SYSTEM } from "@/lib/protokoll";

/**
 * Hintergrund-Jobs der Etappe 1 (laufen im hq-worker, scripts/worker.ts):
 * - Externe Konten sperren sich am Ablaufdatum selbst (docs/PLAN.md). Der Server lässt sie ohnehin schon ab der
 *   ersten Sekunde nicht mehr herein (lib/rechte.ts prüft `bis` bei jeder Anfrage); der Job setzt zusätzlich den
 *   Status „gesperrt“, beendet die Sitzungen und schreibt es ins Protokoll.
 * - Aufräumen: abgelaufene Sitzungen und Bestätigungen, alte Bremsen-Einträge, Protokoll nach 1 Jahr.
 */

/** Sperrt alle Konten mit vorbeigegangenem Ablaufdatum. Gibt die Zahl der gesperrten Konten zurück. */
export async function abgelaufeneKontenSperren(jetzt: Date = new Date()): Promise<number> {
  const faellig = await db()
    .select({ id: konto.id, name: konto.name, email: konto.email, bis: konto.bis })
    .from(konto)
    .where(and(eq(konto.status, "aktiv"), isNotNull(konto.bis), lt(konto.bis, jetzt)));
  for (const k of faellig) {
    // Bedingung nochmal im Update: ein Konto, das gerade verlängert wurde, bleibt unberührt
    const [gesperrt] = await db()
      .update(konto)
      .set({ status: "gesperrt", updatedAt: new Date() })
      .where(and(eq(konto.id, k.id), eq(konto.status, "aktiv"), lt(konto.bis, jetzt)))
      .returning({ id: konto.id });
    if (!gesperrt) continue;
    await db().delete(teamSitzung).where(eq(teamSitzung.userId, k.id));
    await protokolliere(SYSTEM, "Konto am Ablaufdatum automatisch gesperrt", `${k.name} (${k.email})`, "konto");
  }
  return faellig.length;
}

/** Hebt vorübergehende Sperren auf, deren Datum vorbei ist. Gibt die Zahl der freigegebenen Konten zurück. */
export async function abgelaufeneSperrenAufheben(jetzt: Date = new Date()): Promise<number> {
  const frei = await db()
    .update(konto)
    .set({ status: "aktiv", gesperrtBis: null, updatedAt: new Date() })
    .where(and(eq(konto.status, "gesperrt"), isNotNull(konto.gesperrtBis), lt(konto.gesperrtBis, jetzt)))
    .returning({ name: konto.name, email: konto.email });
  for (const k of frei) await protokolliere(SYSTEM, "Vorübergehende Sperre ist abgelaufen, Konto wieder frei", `${k.name} (${k.email})`, "konto");
  return frei.length;
}

/**
 * Videodatenbank: Die Datei eines gepostetes Video wird nach VIDEO_AUFBEWAHRUNG_TAGE Tagen gelöscht (spart Platz). Thema, Stil, Stimme,
 * Skript und Stand bleiben, das Video lässt sich später neu bauen. Gibt die Zahl der gelöschten Dateien zurück.
 */
export async function gepostetVideosLoeschen(jetzt: Date = new Date()): Promise<number> {
  const kandidaten = await db().select().from(markeDatei).where(and(eq(markeDatei.art, "video"), eq(markeDatei.videoStatus, "verwendet"), isNotNull(markeDatei.verwendetAm), isNull(markeDatei.dateiGeloeschtAm)));
  let n = 0;
  for (const v of kandidaten) {
    if (!videoDateiFaellig(v, jetzt)) continue;
    // Bedingung nochmal im Update: ein Video, das gerade zurück auf „Bereit“ gesetzt wurde, bleibt unberührt
    const [weg] = await db().update(markeDatei).set({ dateiGeloeschtAm: jetzt }).where(and(eq(markeDatei.id, v.id), eq(markeDatei.videoStatus, "verwendet"), isNull(markeDatei.dateiGeloeschtAm))).returning({ id: markeDatei.id });
    if (!weg) continue;
    await dateienLoeschen([v.pfad]);
    await protokolliere(SYSTEM, "Videodatei nach dem Posten gelöscht (Videodatenbank)", v.motiv.slice(0, 160), "marke");
    n++;
  }
  return n;
}

/** Alles Abgelaufene wegräumen; das Protokoll behält 1 Jahr */
export async function aufraeumen(jetzt: Date = new Date()): Promise<void> {
  await db().delete(teamSitzung).where(lt(teamSitzung.expiresAt, jetzt));
  await db().delete(bestaetigung).where(lt(bestaetigung.expiresAt, jetzt));
  await db().delete(bremse).where(lt(bremse.lastRequest, jetzt.getTime() - 24 * 60 * 60 * 1000));
  await db().delete(protokoll).where(lt(protokoll.zeit, new Date(jetzt.getTime() - PROTOKOLL_TAGE * 24 * 60 * 60 * 1000)));
  // Etappe 7: erledigte Postfach-Gespräche nach 24 Monaten (docs/MAIL.md)
  await altesLoeschen(jetzt);
  // Etappe 11: abgelaufene Codes und Tokens der KI-Verbindungen, verfallene Entwürfe, altes KI-Protokoll
  await kiAufraeumen(jetzt);
  // Videodatenbank: gepostete Videos nach 14 Tagen von der Platte nehmen
  await gepostetVideosLoeschen(jetzt);
}
