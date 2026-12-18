import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { aenderungsText, titelAusNachricht } from "@/lib/aufgaben-regeln";
import type { AufgabeKarte } from "@/lib/aufgaben-typen";
import { db } from "@/lib/db";
import { aufgabe, nachricht } from "@/lib/db/schema";
import { kanalZugang } from "@/lib/chat/zugriff";
import { Eingabefehler } from "@/lib/team/fehler";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { listeLesen } from "./lesen";
import { anlegen, NUR_INTERN } from "./schreiben";

/**
 * Entwurf B: „Als Aufgabe“ an einer Chat-Nachricht und der Reiter „Aufgaben“ in jedem Kanal (docs/SEITEN.md).
 * Wer eine Aufgabe aus einer Nachricht macht, muss im Kanal Mitglied sein UND Aufgaben anlegen dürfen. Die Aufgabe merkt
 * sich Kanal und Nachricht; wer den Kanal nicht sehen darf, sieht die Aufgabe nicht (lib/aufgaben/zugriff.ts, `sichtbar`).
 */

/** Aus einer Nachricht eine Aufgabe machen: Titel aus dem Text, Zuständig = ich, Status Eingang. Eine Nachricht, ein Mal. */
export async function ausNachricht(z: Zugriff, nachrichtId: string): Promise<{ id: string; nummer: number; schonDa: boolean }> {
  pruefe(z, "aufgaben", "schreiben");
  if (z.konto.rolleSchluessel === "extern") throw new KeinZugriffFehler(NUR_INTERN);
  const [n] = await db()
    .select({ id: nachricht.id, kanalId: nachricht.kanalId, text: nachricht.text, geloescht: nachricht.geloeschtAm, elternId: nachricht.elternId })
    .from(nachricht)
    .where(eq(nachricht.id, nachrichtId));
  if (!n) throw new KeinZugriffFehler("Diese Nachricht gibt es nicht, oder du hast keinen Zugriff darauf.");
  const zug = await kanalZugang(z, n.kanalId);
  if (n.geloescht) throw new Eingabefehler("Diese Nachricht wurde gelöscht.");
  // Schon eine Aufgabe daraus? Dann dieselbe zurückgeben (zweimal klicken legt nichts doppelt an)
  const [da] = await db().select({ id: aufgabe.id, nummer: aufgabe.nummer }).from(aufgabe).where(and(eq(aufgabe.quelle, "chat"), eq(aufgabe.quelleId, nachrichtId), sql`aufgabe.eltern_id is null`));
  if (da) return { ...da, schonDa: true };
  const titel = titelAusNachricht(n.text) || "Aufgabe aus dem Chat";
  const ort = zug.kanal.art === "dm" ? "einer Direktnachricht" : `#${zug.kanal.name ?? ""}`;
  const neu = await anlegen(z, { titel, zustaendigId: z.konto.id, beschreibung: n.text.length > 70 ? n.text : "" }, { kanalId: n.kanalId, nachrichtId: n.id, satz: ort.startsWith("#") ? aenderungsText.angelegtAusChat(ort.slice(1)) : "hat die Aufgabe aus einer Direktnachricht angelegt" });
  return { ...neu, schonDa: false };
}

/** Der Reiter „Aufgaben“ im Kanal: Aufgaben dieses Kanals (nur wer Mitglied ist, sieht ihn) */
export async function proKanal(z: Zugriff, kanalId: string): Promise<{ aufgaben: AufgabeKarte[]; heute: string; darfAendern: boolean }> {
  await kanalZugang(z, kanalId);
  const liste = await listeLesen(z);
  const ids = new Set(
    (await db().select({ id: aufgabe.id }).from(aufgabe).where(and(eq(aufgabe.kanalId, kanalId), sql`aufgabe.eltern_id is null`)).orderBy(desc(aufgabe.nummer)).limit(200)).map((r) => r.id),
  );
  return { aufgaben: liste.aufgaben.filter((a) => ids.has(a.id)), heute: liste.heute, darfAendern: liste.darfAendern };
}

/** Die Aufgaben zu einer Reihe von Nachrichten, damit der Chat „PRE-141 · Mia · Review“ an der Nachricht zeigen kann */
export async function zuNachrichten(z: Zugriff, nachrichtIds: string[]): Promise<Record<string, { id: string; nummer: number; status: string }>> {
  if (nachrichtIds.length === 0) return {};
  const liste = await listeLesen(z);
  const sichtbarIds = new Set(liste.aufgaben.map((a) => a.id));
  const zeilen = await db()
    .select({ id: aufgabe.id, nummer: aufgabe.nummer, status: aufgabe.status, quelleId: aufgabe.quelleId })
    .from(aufgabe)
    .where(and(eq(aufgabe.quelle, "chat"), inArray(aufgabe.quelleId, nachrichtIds), sql`aufgabe.eltern_id is null`));
  const ergebnis: Record<string, { id: string; nummer: number; status: string }> = {};
  for (const r of zeilen) if (r.quelleId && sichtbarIds.has(r.id)) ergebnis[r.quelleId] = { id: r.id, nummer: r.nummer, status: r.status };
  return ergebnis;
}
