"use server";

import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { hinweisMerken } from "@/lib/hinweise";
import { aktionsZugriff } from "@/lib/sitzung";

/** Merkt für die angemeldete Person, dass ein Hinweis erledigt oder eine Seite besucht wurde. Nur eigene Konten, nur bekannte IDs. */
export async function hinweisMerkenAktion(eingabe: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const { id } = z.object({ id: z.string().max(60) }).parse(eingabe);
    const zg = await aktionsZugriff();
    await hinweisMerken(zg.konto.id, id);
  });
}
