import { z } from "zod";
import { suchen } from "@/lib/suche";
import { aktuellerZugriff } from "@/lib/sitzung";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";

export const dynamic = "force-dynamic";

const eingabe = z.object({ q: z.string().max(80).default("") });

/** ⌘K-Suche: GET /api/suche?q=… (nur angemeldet; die Rechte der Person bestimmen, was sie findet) */
export async function GET(anfrage: Request) {
  const person = await aktuellerZugriff();
  if (!person) return Response.json({ fehler: "Nicht angemeldet." }, { status: 401, headers: { "cache-control": "no-store" } });
  // Wie bei den Seiten: Mit offener 2FA-Pflicht gibt es nichts außer der Einrichtung
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(person)) return Response.json({ fehler: "Richte zuerst 2FA ein." }, { status: 403, headers: { "cache-control": "no-store" } });
  const p = eingabe.safeParse({ q: new URL(anfrage.url).searchParams.get("q") ?? "" });
  if (!p.success) return Response.json({ fehler: "Die Suche ist zu lang." }, { status: 400, headers: { "cache-control": "no-store" } });
  return Response.json(await suchen(person, p.data.q), { headers: { "cache-control": "no-store" } });
}
