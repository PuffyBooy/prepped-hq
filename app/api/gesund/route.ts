import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Nie zwischenspeichern: der Check muss bei jedem Aufruf die Datenbank wirklich fragen.
export const dynamic = "force-dynamic";

/**
 * Gesundheits-Check für Auto-Update, Docker-Healthcheck und den Uptime-Monitor.
 * 200 = App läuft und die Datenbank antwortet, sonst 503. Es werden keine Details nach außen gegeben.
 */
export async function GET() {
  const kopf = { "cache-control": "no-store" };
  try {
    await db().execute(sql`select 1`);
    return Response.json({ status: "ok", datenbank: "ok" }, { headers: kopf });
  } catch (fehler) {
    console.error("Gesundheits-Check: Datenbank nicht erreichbar:", fehler instanceof Error ? fehler.message : fehler);
    return Response.json({ status: "fehler", datenbank: "fehler" }, { status: 503, headers: kopf });
  }
}
