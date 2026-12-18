import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { tsqueryAus, vorschau } from "@/lib/chat-regeln";
import type { ChatSuchTreffer } from "@/lib/chat-typen";
import { db } from "@/lib/db";
import { kanal, kanalMitglied, konto, nachricht } from "@/lib/db/schema";
import { darf, type Zugriff } from "@/lib/rechte";

/**
 * Suche über Nachrichten (Postgres-Volltext, `german`, Spalte `suchtext`). Gefunden wird NUR in Kanälen, in denen die
 * Person Mitglied ist (der Join auf `kanal_mitglied` steht in der Abfrage selbst, nicht erst danach im Code). Gelöschte
 * Nachrichten tauchen nicht auf. Ohne Recht „Chat“ gibt es nichts.
 */
export async function nachrichtenSuchen(z: Zugriff, eingabe: string, grenze = 20): Promise<ChatSuchTreffer[]> {
  if (!darf(z, "chat", "lesen")) return [];
  const q = tsqueryAus(eingabe.trim().slice(0, 80));
  if (!q) return [];
  const zeilen = await db()
    .select({
      id: nachricht.id, elternId: nachricht.elternId, kanalId: nachricht.kanalId, kanalName: kanal.name, art: kanal.art,
      autor: konto.name, text: nachricht.text, am: nachricht.erstelltAm,
    })
    .from(nachricht)
    .innerJoin(kanalMitglied, and(eq(kanalMitglied.kanalId, nachricht.kanalId), eq(kanalMitglied.kontoId, z.konto.id)))
    .innerJoin(kanal, eq(kanal.id, nachricht.kanalId))
    .innerJoin(konto, eq(konto.id, nachricht.autorId))
    .where(and(isNull(nachricht.geloeschtAm), sql`${nachricht.suchtext} @@ to_tsquery('german', ${q})`))
    .orderBy(desc(nachricht.erstelltAm))
    .limit(grenze);
  return zeilen.map((r) => ({
    nachrichtId: r.id, elternId: r.elternId, kanalId: r.kanalId, kanalName: r.art === "dm" ? "Direktnachricht" : `#${r.kanalName ?? ""}`,
    autor: r.autor, text: vorschau(r.text, 140), am: r.am.toISOString(),
  }));
}

/** Kanäle nach Name oder Beschreibung (für die ⌘K-Palette): nur eigene und, wenn erlaubt, öffentliche zum Beitreten */
export async function kanaeleSuchen(z: Zugriff, eingabe: string, grenze = 6): Promise<{ id: string; name: string; dabei: boolean }[]> {
  if (!darf(z, "chat", "lesen")) return [];
  const q = eingabe.trim().slice(0, 80).replace(/[%_\\]/g, (c) => `\\${c}`);
  if (!q) return [];
  const extern = z.konto.rolleSchluessel === "extern";
  const zeilen = await db()
    .select({
      id: kanal.id, name: kanal.name, privat: kanal.privat, archiviert: kanal.archiviert,
      // `kanal.id` steht im SQL-Text, weil Drizzle bei nur einer Tabelle Spalten ohne Tabellennamen schreibt (siehe kanaele.ts)
      dabei: sql<boolean>`exists (select 1 from kanal_mitglied m where m.kanal_id = kanal.id and m.konto_id = ${z.konto.id})`,
    })
    .from(kanal)
    .where(and(eq(kanal.art, "kanal"), sql`(${kanal.name} ilike ${`%${q}%`} or ${kanal.beschreibung} ilike ${`%${q}%`})`))
    .orderBy(kanal.name)
    .limit(40);
  return zeilen
    .filter((r) => r.dabei || (!extern && !r.privat && !r.archiviert))
    .slice(0, grenze)
    .map((r) => ({ id: r.id, name: r.name ?? "", dabei: r.dabei }));
}
