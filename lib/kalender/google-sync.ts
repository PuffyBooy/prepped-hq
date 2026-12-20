import "server-only";
import { and, eq, gte, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { googleLoeschung, googleVerbindung, termin } from "@/lib/db/schema";
import {
  ereignisAendern, ereignisAnlegen, ereignisLoeschen, ereignisseLesen, GoogleFehler, googleZuTermin, stammtAusHq,
  terminZuGoogle, tokenErneuern, tokenWiderrufen, type Token,
} from "@/lib/integrationen/google-kalender";
import { SYNC_TAGE_VOR, SYNC_TAGE_ZURUECK, tagVon, wienerZeit } from "@/lib/kalender-regeln";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { protokolliere, SYSTEM, type Akteur } from "@/lib/protokoll";
import { entschluessele, verschluessele } from "@/lib/verschluesselung";

/**
 * Abgleich mit Google Kalender, je Person (Worker-Job „google-sync“, alle 4 Minuten, also höchstens 5 Minuten Verzögerung).
 *
 * Wer bestimmt, ist je Termin EINDEUTIG geregelt:
 *  - Im HQ angelegte Termine (quelle „hq“): das HQ bestimmt. Neu und geändert wird nach Google geschrieben, Löschen im HQ
 *    löscht auch in Google. Änderungen, die jemand in Google an so einem Termin macht, werden NICHT übernommen und beim
 *    nächsten Ändern im HQ überschrieben. Löscht jemand ihn nur in Google, legt der nächste HQ-Abgleich ihn dort neu an,
 *    sobald er im HQ geändert wird.
 *  - Aus Google gelesene Termine (quelle „google“): Google bestimmt. Das HQ spiegelt sie nur (lesen), ändern geht nur dort;
 *    wird einer in Google gelöscht oder geändert, folgt das HQ. Andere sehen sie im HQ nur als „Beschäftigt“.
 * Zuerst schreibt der Abgleich (HQ → Google), dann liest er (Google → HQ); eigene Termine, die so zurückkommen, erkennt er
 * an der Markierung `hqTermin` und überspringt sie.
 * Gäste werden nie gesetzt: Google verschickt keine Einladungen.
 */

export type Abgleich = { geschrieben: number; geloescht: number; gelesen: number; entfernt: number };

export function tokenLesen(tokenEnc: string): Token {
  return JSON.parse(entschluessele(tokenEnc)) as Token;
}
const tokenSchreiben = (t: Token): string => verschluessele(JSON.stringify(t));

/** Speichert (oder ersetzt) die Verbindung einer Person; der Token landet nur verschlüsselt in der Datenbank */
export async function verbindungSpeichern(kontoId: string, token: Token, mail: string): Promise<void> {
  const werte = { tokenEnc: tokenSchreiben(token), googleMail: mail, syncStand: null, letzterSync: null, fehler: null, geaendertAm: new Date() };
  await db().insert(googleVerbindung).values({ kontoId, ...werte }).onConflictDoUpdate({ target: googleVerbindung.kontoId, set: werte });
}

/** Trennt die Verbindung: Zugang bei Google widerrufen, Token und gespiegelte Google-Termine im HQ löschen (eigene HQ-Termine bleiben) */
export async function verbindungTrennen(kontoId: string): Promise<boolean> {
  const [v] = await db().select().from(googleVerbindung).where(eq(googleVerbindung.kontoId, kontoId));
  if (!v) return false;
  try { await tokenWiderrufen(tokenLesen(v.tokenEnc)); } catch { /* Token nicht lesbar: nur im HQ löschen */ }
  await db().transaction(async (tx) => {
    await tx.delete(termin).where(and(eq(termin.erstellerId, kontoId), eq(termin.quelle, "google")));
    await tx.delete(googleLoeschung).where(eq(googleLoeschung.kontoId, kontoId));
    await tx.delete(googleVerbindung).where(eq(googleVerbindung.kontoId, kontoId));
  });
  return true;
}

async function zugriffstoken(v: typeof googleVerbindung.$inferSelect, jetzt: Date): Promise<string> {
  let token = tokenLesen(v.tokenEnc);
  if (token.laeuftAb - 60_000 <= jetzt.getTime()) {
    token = await tokenErneuern(token, jetzt.getTime());
    await db().update(googleVerbindung).set({ tokenEnc: tokenSchreiben(token), geaendertAm: new Date() }).where(eq(googleVerbindung.id, v.id));
  }
  return token.zugriff;
}

/** Gleicht EINE Person ab. Fehler stehen danach in `google_verbindung.fehler` (und werden auch geworfen). */
export async function personAbgleichen(kontoId: string, jetzt: Date = new Date()): Promise<Abgleich> {
  const ergebnis: Abgleich = { geschrieben: 0, geloescht: 0, gelesen: 0, entfernt: 0 };
  const [v] = await db().select().from(googleVerbindung).where(eq(googleVerbindung.kontoId, kontoId));
  if (!v) return ergebnis;
  try {
    const zugriff = await zugriffstoken(v, jetzt);
    await hqNachGoogle(kontoId, v.kalenderId, zugriff, jetzt, ergebnis);
    await googleNachHq(kontoId, v, zugriff, jetzt, ergebnis);
    await db().update(googleVerbindung).set({ letzterSync: jetzt, fehler: null }).where(eq(googleVerbindung.id, v.id));
  } catch (fehler) {
    const text = fehler instanceof GoogleFehler && fehler.neuVerbinden
      ? "Der Zugang zu Google ist abgelaufen oder wurde widerrufen. Bitte neu verbinden."
      : fehler instanceof GoogleFehler ? fehler.message : "Der Abgleich mit Google hat nicht geklappt. Er wird gleich noch einmal versucht.";
    await db().update(googleVerbindung).set({ fehler: text }).where(eq(googleVerbindung.id, v.id));
    throw fehler;
  }
  return ergebnis;
}

async function hqNachGoogle(kontoId: string, kalenderId: string, zugriff: string, jetzt: Date, e: Abgleich): Promise<void> {
  // 1. Im HQ gelöschte Termine auch in Google löschen
  const weg = await db().select().from(googleLoeschung).where(eq(googleLoeschung.kontoId, kontoId));
  for (const l of weg) {
    await ereignisLoeschen(zugriff, kalenderId, l.googleId);
    await db().delete(googleLoeschung).where(eq(googleLoeschung.id, l.id));
    e.geloescht++;
  }
  // 2. Neue und geänderte HQ-Termine schreiben
  const offen = await db().select().from(termin).where(and(
    eq(termin.erstellerId, kontoId), eq(termin.quelle, "hq"),
    or(isNull(termin.googleId), isNull(termin.googleGesendetAm), sql`date_trunc('milliseconds', ${termin.geaendertAm}) > ${termin.googleGesendetAm}`),
  ));
  for (const t of offen) {
    const body = terminZuGoogle(t);
    let r: { id: string; etag: string | null };
    if (t.googleId) {
      try {
        r = await ereignisAendern(zugriff, kalenderId, t.googleId, body);
      } catch (fehler) {
        // In Google gelöscht: neu anlegen (das HQ bestimmt)
        if (!(fehler instanceof GoogleFehler) || (fehler.status !== 404 && fehler.status !== 410)) throw fehler;
        r = await ereignisAnlegen(zugriff, kalenderId, body);
      }
    } else {
      r = await ereignisAnlegen(zugriff, kalenderId, body);
    }
    await db().update(termin).set({ googleId: r.id, googleEtag: r.etag, googleGesendetAm: new Date(Math.max(jetzt.getTime(), t.geaendertAm.getTime())) }).where(eq(termin.id, t.id));
    e.geschrieben++;
  }
}

async function googleNachHq(kontoId: string, v: typeof googleVerbindung.$inferSelect, zugriff: string, jetzt: Date, e: Abgleich): Promise<void> {
  const fenster = { von: wienerZeit(tageDazu(tagVon(jetzt), -SYNC_TAGE_ZURUECK)), bis: wienerZeit(tageDazu(tagVon(jetzt), SYNC_TAGE_VOR)) };
  let stand = v.syncStand;
  let lesen: Awaited<ReturnType<typeof ereignisseLesen>>;
  try {
    lesen = await ereignisseLesen(zugriff, v.kalenderId, { syncToken: stand, ...fenster });
  } catch (fehler) {
    // Sync-Token abgelaufen: alles neu lesen (die Spiegel-Termine werden danach abgeglichen)
    if (!(fehler instanceof GoogleFehler) || fehler.status !== 410 || !stand) throw fehler;
    stand = null;
    lesen = await ereignisseLesen(zugriff, v.kalenderId, { syncToken: null, ...fenster });
  }
  const vollstaendig = stand === null;

  // Termine, die im HQ entstanden sind, bestimmt das HQ: ihre Google-Ids nicht anfassen
  const eigene = new Set((await db().select({ g: termin.googleId }).from(termin).where(and(eq(termin.erstellerId, kontoId), eq(termin.quelle, "hq"), isNotNull(termin.googleId)))).map((x) => x.g));
  const gesehen: string[] = [];
  for (const ev of lesen.ereignisse) {
    if (stammtAusHq(ev) || eigene.has(ev.id)) continue;
    const t = googleZuTermin(ev);
    if (!t) {
      // abgesagt oder nicht übernommen: im HQ entfernen, falls vorhanden
      const weg = await db().delete(termin).where(and(eq(termin.erstellerId, kontoId), eq(termin.quelle, "google"), eq(termin.googleId, ev.id))).returning({ id: termin.id });
      e.entfernt += weg.length;
      continue;
    }
    gesehen.push(t.googleId);
    const werte = { quelle: "google", titel: t.titel, start: t.start, ende: t.ende, ganztag: t.ganztag, ebene: "google", wiederholung: "keine", erinnerungMin: 0, notiz: t.notiz, googleEtag: t.etag, geaendertAm: jetzt };
    await db().insert(termin).values({ ...werte, erstellerId: kontoId, googleId: t.googleId }).onConflictDoUpdate({ target: [termin.erstellerId, termin.googleId], set: werte });
    e.gelesen++;
  }
  if (vollstaendig) {
    // Alles gelesen: Spiegel-Termine, die Google nicht mehr kennt (im Fenster), entfernen
    const bedingung = and(eq(termin.erstellerId, kontoId), eq(termin.quelle, "google"), gte(termin.start, fenster.von), lt(termin.start, fenster.bis), gesehen.length > 0 ? notInArray(termin.googleId, gesehen) : sql`true`);
    const weg = await db().delete(termin).where(bedingung).returning({ id: termin.id });
    e.entfernt += weg.length;
  }
  await db().update(googleVerbindung).set({ syncStand: lesen.syncToken, geaendertAm: new Date() }).where(eq(googleVerbindung.id, v.id));
}

/** Worker-Job: alle verbundenen Personen abgleichen. Der Fehler einer Person stoppt die anderen nicht. */
export async function alleAbgleichen(jetzt: Date = new Date(), akteur: Akteur = SYSTEM): Promise<{ personen: number; fehler: number } & Abgleich> {
  const verbindungen = await db().select({ kontoId: googleVerbindung.kontoId }).from(googleVerbindung);
  const summe = { personen: 0, fehler: 0, geschrieben: 0, geloescht: 0, gelesen: 0, entfernt: 0 };
  for (const v of verbindungen) {
    try {
      const r = await personAbgleichen(v.kontoId, jetzt);
      summe.personen++;
      summe.geschrieben += r.geschrieben; summe.geloescht += r.geloescht; summe.gelesen += r.gelesen; summe.entfernt += r.entfernt;
    } catch (fehler) {
      summe.fehler++;
      console.error("Google-Abgleich fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
  }
  if (summe.geschrieben + summe.geloescht > 0) {
    await protokolliere(akteur, "Google-Abgleich: Termine nach Google geschrieben", `${summe.geschrieben} angelegt/geändert, ${summe.geloescht} gelöscht`, "kalender");
  }
  return summe;
}

