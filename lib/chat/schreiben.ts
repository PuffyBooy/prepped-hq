import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { empfaengerBestimmen, MAX_ANHAENGE, vorschau, type MeldungsArt } from "@/lib/chat-regeln";
import { db } from "@/lib/db";
import { anhang, gespeichert, kanalMitglied, konto, nachricht, nachrichtReaktion } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { darf, KeinZugriffFehler, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { dateienLoeschen } from "./dateien";
import { istAdminOderOwner, kanalMelden, kanalZugang, KEIN_KANAL, schreibenOderFehler } from "./zugriff";

/**
 * Schreiben im Chat. Jede Funktion prüft zuerst `kanalZugang` (Mitglied, Recht „Chat“, nicht archiviert).
 * Bei Änderungen an einer bestehenden Nachricht wird der Kanal AUS DER DATENBANK genommen, nie aus der Eingabe
 * (sonst könnte man mit der ID einer fremden Nachricht und dem eigenen Kanal die Prüfung umgehen).
 */

const TEXT_ART: Record<MeldungsArt, string> = {
  erwaehnung: "hat dich in #{ort} erwähnt",
  antwort: "hat in #{ort} geantwortet",
  nachricht: "hat in #{ort} geschrieben",
};

/** Nachricht oder Thread-Antwort senden. Gibt die ID zurück. */
export async function senden(z: Zugriff, e: { kanalId: string; text: string; elternId?: string | null; anhangIds: string[] }): Promise<{ id: string }> {
  const zug = await kanalZugang(z, e.kanalId);
  schreibenOderFehler(zug, z);
  const text = e.text.trim();
  if (!text && e.anhangIds.length === 0) throw new Eingabefehler("Schreibe etwas oder hänge eine Datei an.");

  let elternAutor: string | null = null;
  let threadTeilnehmer: string[] = [];
  if (e.elternId) {
    const [eltern] = await db().select({ id: nachricht.id, kanalId: nachricht.kanalId, elternId: nachricht.elternId, autorId: nachricht.autorId, geloescht: nachricht.geloeschtAm }).from(nachricht).where(eq(nachricht.id, e.elternId));
    // Eine Antwort gehört immer an den Anfang des Threads in DIESEM Kanal
    if (!eltern || eltern.kanalId !== e.kanalId || eltern.elternId !== null) throw new Eingabefehler("Auf diese Nachricht kann man nicht antworten.");
    if (eltern.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
    elternAutor = eltern.autorId;
    const frueher = await db().select({ autorId: nachricht.autorId }).from(nachricht).where(and(eq(nachricht.elternId, eltern.id), isNull(nachricht.geloeschtAm)));
    threadTeilnehmer = frueher.map((f) => f.autorId);
  }

  const id = await db().transaction(async (tx) => {
    const [neu] = await tx.insert(nachricht).values({ kanalId: e.kanalId, autorId: z.konto.id, text, elternId: e.elternId ?? null }).returning({ id: nachricht.id });
    if (!neu) throw new Error("Nachricht wurde nicht gespeichert.");
    if (e.anhangIds.length > 0) {
      if (new Set(e.anhangIds).size !== e.anhangIds.length || e.anhangIds.length > MAX_ANHAENGE) throw new Eingabefehler("Mit den Dateien stimmt etwas nicht.");
      // Nur eigene, noch nicht verwendete Uploads für DIESEN Kanal
      const belegt = await tx
        .update(anhang)
        .set({ nachrichtId: neu.id })
        .where(and(inArray(anhang.id, e.anhangIds), eq(anhang.hochgeladenVon, z.konto.id), eq(anhang.kanalId, e.kanalId), isNull(anhang.nachrichtId)))
        .returning({ id: anhang.id });
      if (belegt.length !== e.anhangIds.length) throw new Eingabefehler("Eine Datei gibt es nicht mehr oder gehört nicht zu diesem Kanal. Bitte lade sie neu hoch.");
    }
    // Wer schreibt, hat den Kanal damit gelesen. Die Zeit kommt von der Datenbank (`now()`), wie bei den Nachrichten selbst:
    // Zwei Uhren (App und Datenbank) dürfen nie gegeneinander verglichen werden.
    await tx.update(kanalMitglied).set({ gelesenBis: sql`now()` }).where(and(eq(kanalMitglied.kanalId, e.kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
    return neu.id;
  });

  await kanalMelden(e.kanalId);
  await benachrichtigen(z, { id, kanalId: e.kanalId, art: zug.kanal.art, ort: zug.kanal.name ?? "", text, elternAutor, threadTeilnehmer, elternId: e.elternId ?? null });
  return { id };
}

async function benachrichtigen(
  z: Zugriff,
  n: { id: string; kanalId: string; art: "kanal" | "dm"; ort: string; text: string; elternAutor: string | null; threadTeilnehmer: string[]; elternId: string | null },
): Promise<void> {
  const mitglieder = await db()
    .select({ id: konto.id, name: konto.name, meldungen: kanalMitglied.meldungen })
    .from(kanalMitglied)
    .innerJoin(konto, eq(kanalMitglied.kontoId, konto.id))
    .where(and(eq(kanalMitglied.kanalId, n.kanalId), eq(konto.status, "aktiv")));
  const empfaenger = empfaengerBestimmen({ art: n.art, text: n.text, autorId: z.konto.id, mitglieder, elternAutorId: n.elternAutor, threadTeilnehmer: n.threadTeilnehmer });
  for (const [kontoId, art] of empfaenger) {
    // Kein Inhalt für jemanden, der den Chat inzwischen nicht mehr sehen darf
    const zg = await zugriffFuerKonto(kontoId);
    if (!zg || !darf(zg, "chat", "lesen")) continue;
    const kopf = n.art === "dm" ? `${z.konto.name} hat dir geschrieben` : `${z.konto.name} ${TEXT_ART[art].replace("{ort}", n.ort)}`;
    const link = `/chat?kanal=${n.kanalId}${n.elternId ? `&thread=${n.elternId}` : `&nachricht=${n.id}`}`;
    await benachrichtige(kontoId, { art: art === "erwaehnung" ? "erwähnung" : "chat", text: `${kopf}: ${vorschau(n.text, 80)}`, link });
  }
}

/** Die Nachricht samt Kanal-Prüfung: Mitglied sein und im Kanal schreiben dürfen (nicht archiviert) */
async function pruefen(z: Zugriff, id: string) {
  const [n] = await db()
    .select({ id: nachricht.id, kanalId: nachricht.kanalId, autorId: nachricht.autorId, elternId: nachricht.elternId, geloescht: nachricht.geloeschtAm })
    .from(nachricht)
    .where(eq(nachricht.id, id));
  if (!n) throw new KeinZugriffFehler(KEIN_KANAL);
  const zug = await kanalZugang(z, n.kanalId);
  schreibenOderFehler(zug, z);
  return n;
}

/** Eigene Nachricht ändern (Owner und Admin dürfen fremde nur löschen, den Wortlaut ändert nur die Autorin selbst) */
export async function bearbeiten(z: Zugriff, id: string, text: string): Promise<void> {
  const n = await pruefen(z, id);
  if (n.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
  if (n.autorId !== z.konto.id) throw new KeinZugriffFehler("Du kannst nur deine eigenen Nachrichten bearbeiten.");
  await db().update(nachricht).set({ text: text.trim(), bearbeitetAm: new Date() }).where(eq(nachricht.id, id));
  await kanalMelden(n.kanalId);
}

/** Löschen: die eigene Nachricht, oder (Moderation) jede im Kanal als Owner/Admin. Der Text wird entfernt, nicht nur versteckt. */
export async function loeschen(z: Zugriff, id: string): Promise<void> {
  const n = await pruefen(z, id);
  if (n.geloescht) return;
  if (n.autorId !== z.konto.id && !istAdminOderOwner(z)) throw new KeinZugriffFehler("Du kannst nur deine eigenen Nachrichten löschen.");
  await db().update(nachricht).set({ text: "", geloeschtAm: new Date(), angeheftet: false }).where(eq(nachricht.id, id));
  // Dateien dazu: Zeile und Datei auf dem Volume gehen sofort weg
  const weg = await db().delete(anhang).where(eq(anhang.nachrichtId, id)).returning({ pfad: anhang.pfad });
  await dateienLoeschen(weg.map((a) => a.pfad));
  await db().delete(gespeichert).where(eq(gespeichert.nachrichtId, id));
  await kanalMelden(n.kanalId);
}

/** Reaktion setzen oder zurücknehmen (wer schon reagiert hat, nimmt sie damit zurück) */
export async function reagieren(z: Zugriff, id: string, zeichen: string): Promise<void> {
  const n = await pruefen(z, id);
  if (n.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
  const weg = await db().delete(nachrichtReaktion).where(and(eq(nachrichtReaktion.nachrichtId, id), eq(nachrichtReaktion.kontoId, z.konto.id), eq(nachrichtReaktion.zeichen, zeichen))).returning({ id: nachrichtReaktion.id });
  if (weg.length === 0) await db().insert(nachrichtReaktion).values({ nachrichtId: id, kontoId: z.konto.id, zeichen }).onConflictDoNothing();
  await kanalMelden(n.kanalId);
}

/** Anheften gilt für den ganzen Kanal; nur Hauptnachrichten (keine Thread-Antworten) */
export async function anheften(z: Zugriff, id: string, an: boolean): Promise<void> {
  const n = await pruefen(z, id);
  if (n.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
  if (n.elternId) throw new Eingabefehler("Nur Nachrichten im Verlauf lassen sich anheften, keine Antworten im Thread.");
  await db().update(nachricht).set({ angeheftet: an }).where(eq(nachricht.id, id));
  await kanalMelden(n.kanalId);
}

/** „Lösen“ am Thread: als erledigt markieren (und wieder öffnen) */
export async function loesen(z: Zugriff, id: string, geloest: boolean): Promise<void> {
  const n = await pruefen(z, id);
  if (n.elternId) throw new Eingabefehler("Nur der Anfang eines Threads lässt sich lösen.");
  await db().update(nachricht).set({ geloest }).where(eq(nachricht.id, id));
  await kanalMelden(n.kanalId);
}

/** Speichern ist privat (nur für mich) und braucht nur Lese-Zugriff auf den Kanal, nicht Schreib-Recht */
export async function speichern(z: Zugriff, id: string, an: boolean): Promise<void> {
  const [n] = await db().select({ kanalId: nachricht.kanalId, geloescht: nachricht.geloeschtAm }).from(nachricht).where(eq(nachricht.id, id));
  if (!n) throw new KeinZugriffFehler(KEIN_KANAL);
  await kanalZugang(z, n.kanalId);
  if (n.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
  if (an) await db().insert(gespeichert).values({ kontoId: z.konto.id, nachrichtId: id }).onConflictDoNothing();
  else await db().delete(gespeichert).where(and(eq(gespeichert.kontoId, z.konto.id), eq(gespeichert.nachrichtId, id)));
}

