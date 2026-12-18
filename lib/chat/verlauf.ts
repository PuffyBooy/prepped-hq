import "server-only";
import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { istBild } from "@/lib/chat-regeln";
import type { KanalDetails, NachrichtDaten, ThreadDaten, VerlaufDaten } from "@/lib/chat-typen";
import { db } from "@/lib/db";
import { anhang, gespeichert, kanal, kanalMitglied, konto, nachricht, nachrichtReaktion } from "@/lib/db/schema";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { kanalZugang, KEIN_KANAL, mitgliederVon, personenMitChat } from "./zugriff";

/**
 * Lesen im Chat: Verlauf eines Kanals (neueste zuletzt, seitenweise nach oben), ein Thread, Angeheftetes, Dateien.
 * Jede Funktion prüft zuerst `kanalZugang` (Mitglied + Recht „Chat“). Gelöschte Nachrichten behalten Platz und Antworten,
 * ihr Text ist aber nie mehr im Ergebnis (nicht einmal für den Browser, der ihn nur verstecken würde).
 */

export const SEITE = 50;

type Zeile = {
  id: string; kanalId: string; autorId: string; autorName: string; autorFarbe: string; text: string; erstelltAm: Date;
  bearbeitetAm: Date | null; geloeschtAm: Date | null; angeheftet: boolean; geloest: boolean; elternId: string | null;
};

/** Reaktionen, Anhänge, Antwort-Zahlen und „gespeichert“ zu einer Reihe von Nachrichten holen (je eine Abfrage, nicht je Nachricht) */
async function anreichern(z: Zugriff, zeilen: Zeile[]): Promise<NachrichtDaten[]> {
  if (zeilen.length === 0) return [];
  const ids = zeilen.map((r) => r.id);
  const [reaktionen, anhaenge, antworten, gemerkt] = await Promise.all([
    db().select({ nachrichtId: nachrichtReaktion.nachrichtId, zeichen: nachrichtReaktion.zeichen, kontoId: nachrichtReaktion.kontoId }).from(nachrichtReaktion).where(inArray(nachrichtReaktion.nachrichtId, ids)),
    db().select({ id: anhang.id, nachrichtId: anhang.nachrichtId, name: anhang.name, groesse: anhang.groesse, mime: anhang.mime }).from(anhang).where(inArray(anhang.nachrichtId, ids)).orderBy(asc(anhang.erstelltAm)),
    db()
      .select({ elternId: nachricht.elternId, n: sql<number>`count(*)::int`, zuletzt: sql<Date>`max(${nachricht.erstelltAm})` })
      .from(nachricht)
      .where(and(inArray(nachricht.elternId, ids), isNull(nachricht.geloeschtAm)))
      .groupBy(nachricht.elternId),
    db().select({ nachrichtId: gespeichert.nachrichtId }).from(gespeichert).where(and(eq(gespeichert.kontoId, z.konto.id), inArray(gespeichert.nachrichtId, ids))),
  ]);
  const meine = new Set(gemerkt.map((g) => g.nachrichtId));
  return zeilen.map((r) => {
    const geloescht = r.geloeschtAm !== null;
    const zaehler = new Map<string, { n: number; ich: boolean }>();
    for (const x of reaktionen.filter((x) => x.nachrichtId === r.id)) {
      const alt = zaehler.get(x.zeichen) ?? { n: 0, ich: false };
      zaehler.set(x.zeichen, { n: alt.n + 1, ich: alt.ich || x.kontoId === z.konto.id });
    }
    const a = antworten.find((x) => x.elternId === r.id);
    return {
      id: r.id, kanalId: r.kanalId, autorId: r.autorId, autorName: r.autorName, autorFarbe: r.autorFarbe,
      text: geloescht ? "" : r.text,
      erstelltAm: r.erstelltAm.toISOString(), bearbeitet: r.bearbeitetAm !== null && !geloescht, geloescht,
      angeheftet: r.angeheftet && !geloescht, geloest: r.geloest, elternId: r.elternId,
      antworten: a?.n ?? 0, letzteAntwort: a?.zuletzt ? new Date(a.zuletzt).toISOString() : null,
      reaktionen: geloescht ? [] : [...zaehler].map(([zeichen, v]) => ({ zeichen, n: v.n, ich: v.ich })),
      anhaenge: geloescht ? [] : anhaenge.filter((x) => x.nachrichtId === r.id).map((x) => ({ id: x.id, name: x.name, groesse: x.groesse, bild: istBild(x.mime) })),
      gespeichert: meine.has(r.id),
    };
  });
}

const spalten = {
  id: nachricht.id, kanalId: nachricht.kanalId, autorId: nachricht.autorId, autorName: konto.name, autorFarbe: konto.farbe, text: nachricht.text,
  erstelltAm: nachricht.erstelltAm, bearbeitetAm: nachricht.bearbeitetAm, geloeschtAm: nachricht.geloeschtAm, angeheftet: nachricht.angeheftet,
  geloest: nachricht.geloest, elternId: nachricht.elternId,
};

/** Der Verlauf eines Kanals: die letzten 50 Hauptnachrichten (ohne Thread-Antworten), mit `vor` die davor */
export async function verlaufLesen(z: Zugriff, kanalId: string, vor?: Date | null): Promise<VerlaufDaten> {
  await kanalZugang(z, kanalId);
  const bedingung = and(eq(nachricht.kanalId, kanalId), isNull(nachricht.elternId), vor ? lt(nachricht.erstelltAm, vor) : undefined);
  const zeilen = await db().select(spalten).from(nachricht).innerJoin(konto, eq(nachricht.autorId, konto.id)).where(bedingung).orderBy(desc(nachricht.erstelltAm)).limit(SEITE + 1);
  const mehr = zeilen.length > SEITE;
  const seite = zeilen.slice(0, SEITE).reverse();
  return { nachrichten: await anreichern(z, seite), mehr };
}

/** Eine Nachricht mit allen Antworten. Die Nachricht muss in einem Kanal liegen, in dem die Person Mitglied ist. */
export async function threadLesen(z: Zugriff, nachrichtId: string): Promise<ThreadDaten> {
  const [eltern] = await db().select(spalten).from(nachricht).innerJoin(konto, eq(nachricht.autorId, konto.id)).where(eq(nachricht.id, nachrichtId));
  if (!eltern) throw new KeinZugriffFehler(KEIN_KANAL);
  // Thread-Antworten haben selbst einen Eltern-Verweis: den Anfang des Threads nehmen
  const wurzelId = eltern.elternId ?? eltern.id;
  const [wurzel] = wurzelId === eltern.id ? [eltern] : await db().select(spalten).from(nachricht).innerJoin(konto, eq(nachricht.autorId, konto.id)).where(eq(nachricht.id, wurzelId));
  if (!wurzel) throw new KeinZugriffFehler(KEIN_KANAL);
  await kanalZugang(z, wurzel.kanalId);
  const antworten = await db().select(spalten).from(nachricht).innerJoin(konto, eq(nachricht.autorId, konto.id)).where(eq(nachricht.elternId, wurzel.id)).orderBy(asc(nachricht.erstelltAm));
  const [w, ...rest] = await anreichern(z, [wurzel, ...antworten]);
  if (!w) throw new KeinZugriffFehler(KEIN_KANAL);
  return { eltern: w, antworten: rest };
}

/** Seitenpanel: Mitglieder, Angeheftetes, Dateien. „hinzufügbar“ bekommt nur, wer den Kanal verwalten darf. */
export async function detailsLesen(z: Zugriff, kanalId: string): Promise<KanalDetails> {
  const zug = await kanalZugang(z, kanalId);
  const [mitglieder, pins, dateien] = await Promise.all([
    mitgliederVon(kanalId),
    db().select(spalten).from(nachricht).innerJoin(konto, eq(nachricht.autorId, konto.id)).where(and(eq(nachricht.kanalId, kanalId), eq(nachricht.angeheftet, true), isNull(nachricht.geloeschtAm))).orderBy(desc(nachricht.erstelltAm)).limit(30),
    db()
      .select({ id: anhang.id, name: anhang.name, groesse: anhang.groesse, mime: anhang.mime, von: konto.name, am: anhang.erstelltAm })
      .from(anhang)
      .innerJoin(nachricht, eq(anhang.nachrichtId, nachricht.id))
      .innerJoin(konto, eq(anhang.hochgeladenVon, konto.id))
      .where(and(eq(anhang.kanalId, kanalId), isNull(nachricht.geloeschtAm)))
      .orderBy(desc(anhang.erstelltAm))
      .limit(50),
  ]);
  let hinzufuegbar: KanalDetails["hinzufuegbar"] = [];
  if (zug.darfVerwalten && !zug.kanal.archiviert) {
    const drin = new Set(mitglieder.map((m) => m.id));
    hinzufuegbar = (await personenMitChat()).filter((p) => !drin.has(p.id)).map((p) => ({ id: p.id, name: p.name, farbe: p.farbe, rolle: p.extern ? `${p.rolle} (extern)` : p.rolle }));
  }
  return {
    mitglieder,
    angeheftet: await anreichern(z, pins),
    dateien: dateien.map((d) => ({ id: d.id, name: d.name, groesse: d.groesse, bild: istBild(d.mime), von: d.von, am: d.am.toISOString() })),
    hinzufuegbar,
  };
}

/** Kanal als gelesen markieren (bis jetzt). Nur für die eigene Mitgliedschaft. */
export async function alsGelesenMarkieren(z: Zugriff, kanalId: string): Promise<void> {
  await kanalZugang(z, kanalId);
  await db().update(kanalMitglied).set({ gelesenBis: sql`now()` }).where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
}

/** Meine gespeicherten Nachrichten, nur aus Kanälen, in denen ich (noch) Mitglied bin */
export async function gespeicherteLesen(z: Zugriff): Promise<(NachrichtDaten & { kanalName: string })[]> {
  pruefe(z, "chat", "lesen");
  const zeilen = await db()
    .select({ ...spalten, kanalName: sql<string>`coalesce(${kanal.name}, 'Direktnachricht')` })
    .from(gespeichert)
    .innerJoin(nachricht, eq(gespeichert.nachrichtId, nachricht.id))
    .innerJoin(konto, eq(nachricht.autorId, konto.id))
    .innerJoin(kanalMitglied, and(eq(kanalMitglied.kanalId, nachricht.kanalId), eq(kanalMitglied.kontoId, z.konto.id)))
    .innerJoin(kanal, eq(kanal.id, nachricht.kanalId))
    .where(and(eq(gespeichert.kontoId, z.konto.id), isNull(nachricht.geloeschtAm)))
    .orderBy(desc(gespeichert.erstelltAm))
    .limit(50);
  const daten = await anreichern(z, zeilen);
  return daten.map((d, i) => ({ ...d, kanalName: zeilen[i]?.kanalName ?? "" }));
}

