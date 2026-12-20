"use server";

import { z as zod } from "zod";
import { aktionsZugriff } from "@/lib/sitzung";
import { anfragePruefen, codeAusstellen, OAuthFehler } from "@/lib/ki/oauth";
import { protokolliere } from "@/lib/protokoll";

/**
 * Zustimmung einer Person zur Verbindung einer KI. Die Angaben aus dem Formular werden NEU geprüft (nichts aus dem Browser gilt als
 * geprüft): Client, Weiterleitungs-Adresse, PKCE. Zurück kommt die Adresse, zu der der Browser weitergeleitet wird (mit Code und state,
 * oder mit error=access_denied bei „Abbrechen“).
 */
const eingabe = zod.object({
  entscheidung: zod.enum(["erlauben", "abbrechen"]),
  client_id: zod.string().max(200), redirect_uri: zod.string().max(500), response_type: zod.string().max(20),
  code_challenge: zod.string().max(200), code_challenge_method: zod.string().max(20),
  resource: zod.string().max(500).optional(), state: zod.string().max(2000).optional(),
});

export type ZustimmungErgebnis = { ok: true; weiter: string } | { ok: false; fehler: string };

export async function zustimmenAktion(roh: unknown): Promise<ZustimmungErgebnis> {
  const p = eingabe.safeParse(roh);
  if (!p.success) return { ok: false, fehler: "Die Anfrage ist ungültig." };
  const e = p.data;
  try {
    const z = await aktionsZugriff();
    const { client, anfrage } = await anfragePruefen({ ...e, resource: e.resource || undefined, state: e.state || undefined });
    const ziel = new URL(anfrage.redirectUri);
    if (e.entscheidung === "abbrechen") {
      ziel.searchParams.set("error", "access_denied");
      if (anfrage.state) ziel.searchParams.set("state", anfrage.state);
      return { ok: true, weiter: ziel.toString() };
    }
    const code = await codeAusstellen(z, anfrage);
    ziel.searchParams.set("code", code);
    if (anfrage.state) ziel.searchParams.set("state", anfrage.state);
    await protokolliere(z.akteur, "KI-Verbindung erlaubt", client.name, "ki");
    return { ok: true, weiter: ziel.toString() };
  } catch (f) {
    if (f instanceof OAuthFehler) return { ok: false, fehler: f.message };
    console.error("Zustimmung fehlgeschlagen:", f instanceof Error ? f.message : f);
    return { ok: false, fehler: "Das hat nicht geklappt. Bitte versuche es gleich noch einmal." };
  }
}
