import "server-only";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { Verteiler, type Ereignis } from "@/lib/echtzeit-verteiler";

/**
 * Echtzeit mit Postgres LISTEN/NOTIFY + Server-Sent Events (docs/ARCHITEKTUR.md). Kein Redis, kein WebSocket-Server.
 *
 * - `melden()` sendet `NOTIFY hq, '<json>'` mit Bereich, ID und Empfängern. Das geht aus jedem Prozess (App oder Worker).
 * - Jeder App-Prozess hält GENAU EINE `LISTEN`-Verbindung und verteilt an seine offenen Ströme (lib/echtzeit-verteiler.ts).
 * - Die Nachricht enthält nur IDs, nie Inhalte (Postgres begrenzt NOTIFY auf 8000 Byte, und Inhalte gehören nicht in den Kanal).
 *   Der Browser holt den Inhalt danach selbst, mit seinen eigenen Rechten.
 */

const KANAL = "hq";

type Globaler = { __hqEchtzeit?: { verteiler: Verteiler; zuhoerer?: Promise<void> } };
const global = globalThis as unknown as Globaler;

/** Der Verteiler dieses Prozesses (im Dev-Modus über Neuladen hinweg derselbe) */
export function verteiler(): Verteiler {
  global.__hqEchtzeit ??= { verteiler: new Verteiler() };
  return global.__hqEchtzeit.verteiler;
}

/** Sendet ein Ereignis an alle App-Prozesse (und damit an die Browser der Empfänger:innen) */
export async function melden(e: Ereignis): Promise<void> {
  const nutzlast = JSON.stringify(e);
  // pg_notify statt NOTIFY: nimmt die Nutzlast als Parameter (kein Zusammenbauen von SQL-Text)
  await db().execute(sql`select pg_notify(${KANAL}, ${nutzlast})`);
}

function lesen(nutzlast: string): Ereignis | null {
  try {
    const e = JSON.parse(nutzlast) as Partial<Ereignis>;
    if (typeof e.bereich !== "string") return null;
    if (e.empfaenger !== "alle" && !(Array.isArray(e.empfaenger) && e.empfaenger.every((x) => typeof x === "string"))) return null;
    return { bereich: e.bereich, id: typeof e.id === "string" ? e.id : undefined, empfaenger: e.empfaenger };
  } catch {
    return null;
  }
}

/**
 * Startet (einmal je Prozess) die LISTEN-Verbindung. Eine eigene Verbindung, nicht aus dem Pool, damit sie nie
 * von Abfragen belegt wird. Bricht sie ab, verbindet `postgres` selbst neu und hört erneut zu; die Browser holen
 * sich nach einem Abbruch ihres Stroms den Stand ohnehin neu (api/echtzeit, Client).
 */
export function zuhoeren(): Promise<void> {
  const eintrag = (global.__hqEchtzeit ??= { verteiler: new Verteiler() });
  eintrag.zuhoerer ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL fehlt (siehe .env.example).");
    const sql = postgres(url, { max: 1, idle_timeout: 0, connect_timeout: 10, onnotice: () => {} });
    await sql.listen(KANAL, (nutzlast) => {
      const e = lesen(nutzlast);
      if (e) eintrag.verteiler.verteilen(e);
    });
  })().catch((fehler) => {
    // beim nächsten Aufruf neu versuchen
    eintrag.zuhoerer = undefined;
    throw fehler;
  });
  return eintrag.zuhoerer;
}
