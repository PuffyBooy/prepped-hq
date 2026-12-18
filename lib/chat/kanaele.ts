import "server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { dmTitel, kanalNameBereinigen, type Meldungen } from "@/lib/chat-regeln";
import type { KanalImBrowser, KanalZeile } from "@/lib/chat-typen";
import { db } from "@/lib/db";
import { kanal, kanalMitglied, konto, nachricht } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { protokolliere } from "@/lib/protokoll";
import { darf, KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { istAdminOderOwner, istExtern, kanalMelden, kanalZugang, KEIN_KANAL, mitgliedIds, personenMitChat } from "./zugriff";

/**
 * Kanäle und Direktnachrichten: Liste, Anlegen, Beitreten, Verlassen, Mitglieder, Meldungen, Archiv.
 * Regeln (docs/PLAN.md, Etappe 3): Externe sehen nur Kanäle, in die sie eingeladen sind. Sie können nichts beitreten,
 * keine Kanäle anlegen und keine Direktnachrichten beginnen. Privat und Direktnachrichten sieht kein Nicht-Mitglied.
 */

/** Meine Kanäle und Direktnachrichten mit Ungelesen-Zahl */
export async function meineKanaele(z: Zugriff): Promise<KanalZeile[]> {
  pruefe(z, "chat", "lesen");
  const ich = z.konto.id;
  const zeilen = await db()
    .select({
      id: kanal.id, name: kanal.name, art: kanal.art, beschreibung: kanal.beschreibung, privat: kanal.privat, archiviert: kanal.archiviert,
      erstelltVon: kanal.erstelltVon, meldungen: kanalMitglied.meldungen,
      ungelesen: sql<number>`(select count(*)::int from ${nachricht} where ${nachricht.kanalId} = ${kanal.id} and ${nachricht.erstelltAm} > ${kanalMitglied.gelesenBis} and ${nachricht.autorId} <> ${ich} and ${nachricht.geloeschtAm} is null)`,
    })
    .from(kanalMitglied)
    .innerJoin(kanal, eq(kanalMitglied.kanalId, kanal.id))
    .where(eq(kanalMitglied.kontoId, ich))
    .orderBy(asc(kanal.name));

  const dmIds = zeilen.filter((r) => r.art === "dm").map((r) => r.id);
  const andere = dmIds.length
    ? await db()
        .select({ kanalId: kanalMitglied.kanalId, name: konto.name })
        .from(kanalMitglied)
        .innerJoin(konto, eq(kanalMitglied.kontoId, konto.id))
        .where(and(inArray(kanalMitglied.kanalId, dmIds), ne(kanalMitglied.kontoId, ich)))
    : [];
  const schreiben = darf(z, "chat", "schreiben");
  const adminOderOwner = istAdminOderOwner(z);

  const liste: KanalZeile[] = zeilen.map((r) => {
    const art = r.art === "dm" ? "dm" : "kanal";
    const meldungen: Meldungen = r.meldungen === "alle" || r.meldungen === "stumm" ? r.meldungen : "erwaehnungen";
    return {
      id: r.id,
      art,
      name: art === "dm" ? dmTitel(andere.filter((a) => a.kanalId === r.id).map((a) => a.name)) : (r.name ?? ""),
      beschreibung: r.beschreibung,
      privat: r.privat,
      archiviert: r.archiviert,
      ungelesen: r.ungelesen,
      meldungen,
      verwalten: art === "kanal" && schreiben && (adminOderOwner || r.erstelltVon === ich),
      schreiben: !r.archiviert && schreiben,
    };
  });
  return liste.sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/** „Alle Kanäle“: öffentliche Kanäle zum Beitreten, dazu meine eigenen privaten. Externe bekommen nur ihre eigenen. */
export async function alleKanaele(z: Zugriff): Promise<KanalImBrowser[]> {
  pruefe(z, "chat", "lesen");
  const ich = z.konto.id;
  const zeilen = await db()
    .select({
      id: kanal.id, name: kanal.name, beschreibung: kanal.beschreibung, archiviert: kanal.archiviert, privat: kanal.privat,
      // Achtung: In Abfragen mit nur einer Tabelle schreibt Drizzle Spalten ohne Tabellennamen. Darum steht `kanal.id`
      // hier ausdrücklich im SQL-Text (sonst wäre `id` die Spalte der Unterabfrage selbst).
      mitglieder: sql<number>`(select count(*)::int from kanal_mitglied m where m.kanal_id = kanal.id)`,
      dabei: sql<boolean>`exists (select 1 from kanal_mitglied m where m.kanal_id = kanal.id and m.konto_id = ${ich})`,
    })
    .from(kanal)
    .where(eq(kanal.art, "kanal"))
    .orderBy(asc(kanal.name));
  const extern = istExtern(z);
  return zeilen
    .filter((r) => r.dabei || (!extern && !r.privat && !r.archiviert))
    .map((r) => ({ id: r.id, name: r.name ?? "", beschreibung: r.beschreibung, mitglieder: r.mitglieder, dabei: r.dabei, archiviert: r.archiviert }));
}

export async function kanalAnlegen(z: Zugriff, roh: { name: string; beschreibung: string; privat: boolean }): Promise<{ id: string }> {
  pruefe(z, "chat", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler("Externe können keine Kanäle anlegen.");
  const n = kanalNameBereinigen(roh.name);
  if (!n.ok) throw new Eingabefehler(n.fehler);
  const [gleich] = await db().select({ id: kanal.id }).from(kanal).where(and(eq(kanal.art, "kanal"), sql`lower(${kanal.name}) = ${n.name}`));
  if (gleich) throw new Eingabefehler(`Einen Kanal #${n.name} gibt es schon.`);
  const id = await db().transaction(async (tx) => {
    const [neu] = await tx
      .insert(kanal)
      .values({ name: n.name, art: "kanal", beschreibung: roh.beschreibung, privat: roh.privat, erstelltVon: z.konto.id })
      .returning({ id: kanal.id });
    if (!neu) throw new Error("Kanal wurde nicht angelegt.");
    await tx.insert(kanalMitglied).values({ kanalId: neu.id, kontoId: z.konto.id });
    return neu.id;
  });
  await protokolliere(z.akteur, roh.privat ? "Privaten Chat-Kanal angelegt" : "Chat-Kanal angelegt", `#${n.name}`, "chat");
  await kanalMelden(id);
  return { id };
}

/** Einem öffentlichen Kanal selbst beitreten */
export async function beitreten(z: Zugriff, kanalId: string): Promise<void> {
  pruefe(z, "chat", "lesen");
  if (istExtern(z)) throw new KeinZugriffFehler(KEIN_KANAL);
  const [k] = await db().select({ id: kanal.id, privat: kanal.privat, art: kanal.art, archiviert: kanal.archiviert }).from(kanal).where(eq(kanal.id, kanalId));
  if (!k || k.privat || k.art !== "kanal") throw new KeinZugriffFehler(KEIN_KANAL);
  if (k.archiviert) throw new Eingabefehler("Dieser Kanal ist archiviert.");
  await db().insert(kanalMitglied).values({ kanalId, kontoId: z.konto.id }).onConflictDoNothing();
  await kanalMelden(kanalId);
}

export async function verlassen(z: Zugriff, kanalId: string): Promise<void> {
  const zug = await kanalZugang(z, kanalId);
  if (zug.kanal.art === "dm") throw new Eingabefehler("Eine Direktnachricht kann man nicht verlassen. Du kannst sie stumm stellen.");
  const ids = await mitgliedIds(kanalId);
  await db().delete(kanalMitglied).where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
  await kanalMelden(kanalId, ids);
}

const NUR_VERWALTER = "Das darf nur, wer den Kanal angelegt hat, ein Admin oder der Owner.";

/** Person zu einem Kanal hinzufügen (wer den Kanal verwalten darf). Auch Externe lassen sich hier gezielt einladen. */
export async function mitgliedHinzufuegen(z: Zugriff, kanalId: string, kontoId: string): Promise<void> {
  const zug = await kanalZugang(z, kanalId);
  if (!zug.darfVerwalten) throw new KeinZugriffFehler(NUR_VERWALTER);
  if (zug.kanal.archiviert) throw new Eingabefehler("Dieser Kanal ist archiviert.");
  const kandidat = (await personenMitChat()).find((p) => p.id === kontoId);
  if (!kandidat) throw new Eingabefehler("Diese Person gibt es nicht oder sie hat keinen Zugang zum Chat.");
  const [schon] = await db().select({ id: kanalMitglied.id }).from(kanalMitglied).where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, kontoId)));
  if (schon) return;
  await db().insert(kanalMitglied).values({ kanalId, kontoId });
  await protokolliere(z.akteur, "Person zu Chat-Kanal hinzugefügt", `${kandidat.name} → #${zug.kanal.name ?? ""}`, "chat");
  await benachrichtige(kontoId, { art: "chat", text: `${z.konto.name} hat dich zu #${zug.kanal.name ?? ""} hinzugefügt.`, link: `/chat?kanal=${kanalId}` });
  await kanalMelden(kanalId);
}


export async function mitgliedEntfernen(z: Zugriff, kanalId: string, kontoId: string): Promise<void> {
  const zug = await kanalZugang(z, kanalId);
  if (kontoId === z.konto.id) return verlassen(z, kanalId);
  if (!zug.darfVerwalten) throw new KeinZugriffFehler(NUR_VERWALTER);
  const ids = await mitgliedIds(kanalId);
  const [weg] = await db().delete(kanalMitglied).where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, kontoId))).returning({ id: kanalMitglied.id });
  if (!weg) return;
  const [person] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, kontoId));
  await protokolliere(z.akteur, "Person aus Chat-Kanal entfernt", `${person?.name ?? "?"} ← #${zug.kanal.name ?? ""}`, "chat");
  await kanalMelden(kanalId, ids);
}

/** Meine Benachrichtigungen für diesen Kanal: alle, nur Erwähnungen, stumm */
export async function meldungenSetzen(z: Zugriff, kanalId: string, meldungen: Meldungen): Promise<void> {
  await kanalZugang(z, kanalId);
  await db().update(kanalMitglied).set({ meldungen }).where(and(eq(kanalMitglied.kanalId, kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
}

export async function archivSetzen(z: Zugriff, kanalId: string, archiviert: boolean): Promise<void> {
  const zug = await kanalZugang(z, kanalId);
  if (!zug.darfVerwalten) throw new KeinZugriffFehler(NUR_VERWALTER);
  if (zug.kanal.standard === "general") throw new Eingabefehler("#general kann nicht archiviert werden.");
  await db().update(kanal).set({ archiviert }).where(eq(kanal.id, kanalId));
  await protokolliere(z.akteur, archiviert ? "Chat-Kanal archiviert" : "Chat-Kanal wiederhergestellt", `#${zug.kanal.name ?? ""}`, "chat");
  await kanalMelden(kanalId);
}

/** Personen, mit denen man eine Direktnachricht beginnen kann: aktive Konten mit Chat-Recht, keine Externen */
export async function personenFuerDirektnachricht(z: Zugriff): Promise<{ id: string; name: string; rolle: string }[]> {
  pruefe(z, "chat", "schreiben");
  if (istExtern(z)) return [];
  return (await personenMitChat(z.konto.id)).filter((p) => !p.extern).map((p) => ({ id: p.id, name: p.name, rolle: p.rolle }));
}

/** Direktnachricht (oder Gruppe) mit den genannten Personen: gibt es schon genau diese Runde, wird sie wiederverwendet */
export async function direktnachrichtOeffnen(z: Zugriff, kontoIds: string[]): Promise<{ id: string }> {
  pruefe(z, "chat", "schreiben");
  if (istExtern(z)) throw new KeinZugriffFehler("Externe können keine Direktnachrichten beginnen.");
  const andere = [...new Set(kontoIds)].filter((id) => id !== z.konto.id);
  if (andere.length === 0) throw new Eingabefehler("Wähle mindestens eine andere Person.");
  const erlaubt = new Map((await personenMitChat(z.konto.id)).map((p) => [p.id, p]));
  for (const id of andere) {
    const p = erlaubt.get(id);
    if (!p) throw new Eingabefehler("Eine der Personen gibt es nicht oder sie hat keinen Zugang zum Chat.");
    if (p.extern) throw new Eingabefehler(`${p.name} ist extern. Externe sind nur in Kanälen, in die sie eingeladen sind.`);
  }
  const runde = [z.konto.id, ...andere].sort();
  const vorhandene = await db()
    .select({ kanalId: kanalMitglied.kanalId, ids: sql<string[]>`array_agg(${kanalMitglied.kontoId}::text)` })
    .from(kanalMitglied)
    .innerJoin(kanal, eq(kanalMitglied.kanalId, kanal.id))
    .where(eq(kanal.art, "dm"))
    .groupBy(kanalMitglied.kanalId);
  // Beide Seiten in JavaScript sortieren: Die Sortierung der Datenbank kann von der hier abweichen
  const da = vorhandene.find((v) => v.ids.length === runde.length && [...v.ids].sort().every((x, i) => x === runde[i]));
  if (da) return { id: da.kanalId };
  const id = await db().transaction(async (tx) => {
    const [neu] = await tx.insert(kanal).values({ art: "dm", name: null, privat: true, erstelltVon: z.konto.id }).returning({ id: kanal.id });
    if (!neu) throw new Error("Direktnachricht wurde nicht angelegt.");
    await tx.insert(kanalMitglied).values(runde.map((kontoId) => ({ kanalId: neu.id, kontoId, meldungen: "alle" })));
    return neu.id;
  });
  await kanalMelden(id);
  return { id };
}

