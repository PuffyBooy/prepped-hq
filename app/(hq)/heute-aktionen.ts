"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { alarmGesehen } from "@/lib/heute";
import { alsGelesen } from "@/lib/benachrichtigungen";
import { aktionsZugriff } from "@/lib/sitzung";

/** Direkt-Aktionen in „Braucht dich“ (docs/SEITEN.md: „Erledigt“, „Gesehen“). Rechte: siehe lib/heute.ts und lib/benachrichtigungen.ts */

const id = z.object({ id: z.string().uuid() });

export async function hinweisErledigtAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = id.parse(roh);
    await alsGelesen((await aktionsZugriff()).konto.id, [p.id]);
    revalidatePath("/");
  });
}

export async function alarmGesehenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = id.parse(roh);
    await alarmGesehen(await aktionsZugriff(), p.id);
    revalidatePath("/");
  });
}
