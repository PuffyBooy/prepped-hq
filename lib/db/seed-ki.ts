import { count, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { einstellung, kiAktion, konto } from "./schema";

/**
 * Beispieldaten für „KI verbinden“ (Etappe 11), nur erfundene Einträge nach entwurf/BRIEF.md und klar als Beispiel benannt:
 * die Einstellungen des Owners (alle internen dürfen, alle KIs erlaubt) und im Protokoll von Alex zwei gelesene Aufrufe und ein
 * OFFENER Aufgaben-Entwurf zum Ausprobieren von „Bestätigen“ und „Ablehnen“. Es gibt keine echte Verbindung und kein Token.
 * Läuft nur, wenn es noch kein KI-Protokoll gibt.
 */
export async function kiSeed(db: PostgresJsDatabase<Record<string, unknown>>): Promise<{ angelegt: number }> {
  await db.insert(einstellung).values([{ schluessel: "ki_wer", wertJson: "intern" }, { schluessel: "ki_erlaubt", wertJson: ["claude", "chatgpt", "andere"] }]).onConflictDoNothing({ target: einstellung.schluessel });
  const [vorhanden] = await db.select({ n: count() }).from(kiAktion);
  if ((vorhanden?.n ?? 0) > 0) return { angelegt: 0 };
  const [alex] = await db.select({ id: konto.id }).from(konto).where(eq(konto.email, "alex@prepped.at"));
  if (!alex) return { angelegt: 0 };
  const vor = (min: number) => new Date(Date.now() - min * 60_000);
  await db.insert(kiAktion).values([
    { kontoId: alex.id, ki: "claude", werkzeug: "aufgaben_suchen", bereich: "aufgaben", art: "lesen", was: "Aufgaben gesucht (Beispiel, 4 Treffer)", ziel: "alle", status: "gelesen", erstelltAm: vor(95) },
    { kontoId: alex.id, ki: "claude", werkzeug: "fristen_lesen", bereich: "foerderungen", art: "lesen", was: "Fristen gelesen (Beispiel, 3 offen)", ziel: "Förderungen & Fristen", status: "gelesen", erstelltAm: vor(90) },
    {
      kontoId: alex.id, ki: "claude", werkzeug: "aufgabe_entwerfen", bereich: "aufgaben", art: "entwurf", was: "Aufgaben-Entwurf angelegt (Beispiel)", ziel: "Story zu Lernmythen planen", status: "offen", brauchtBestaetigung: true, erstelltAm: vor(30),
      payloadJson: JSON.stringify({ art: "aufgabe", titel: "Story zu Lernmythen planen", beschreibung: "Beispiel-Entwurf: Drei Mythen sammeln und als Story-Reihe skizzieren.", zustaendigId: null, zustaendigName: null, frist: null, prio: "mittel" }),
    },
  ]);
  return { angelegt: 3 };
}
