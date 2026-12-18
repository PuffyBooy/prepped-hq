import "server-only";
import { asc, eq } from "drizzle-orm";
import { entwurfLesen } from "@/lib/aufgaben-entwurf";
import { wienerTag } from "@/lib/datum";
import { db } from "@/lib/db";
import { projekt } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { anlegen, NUR_INTERN } from "./schreiben";
import { personenMitAufgaben } from "./zugriff";

/**
 * Die Eingabezeile „Neue Aufgabe anlegen“ (docs/SEITEN.md): Der Server liest `@person`, `#projekt` und `bis <Datum>`
 * selbst aus dem Text (der Browser schickt nur den Rohtext), damit die Regeln an einer Stelle stehen und getestet sind.
 * Ohne `#projekt` gilt das Projekt, das gerade offen ist. Ohne `@person` ist niemand zuständig.
 */
export async function ausZeile(z: Zugriff, roh: { text: string; projektId?: string | null }, jetzt: Date = new Date()): Promise<{ id: string; nummer: number }> {
  pruefe(z, "aufgaben", "schreiben");
  if (z.konto.rolleSchluessel === "extern") throw new KeinZugriffFehler(NUR_INTERN);
  const [personen, projekte] = await Promise.all([
    personenMitAufgaben(jetzt),
    db().select({ id: projekt.id, name: projekt.name }).from(projekt).where(eq(projekt.status, "aktiv")).orderBy(asc(projekt.name)),
  ]);
  const e = entwurfLesen(roh.text, wienerTag(jetzt), personen, projekte);
  if (!e.titel) throw new Eingabefehler("Schreibe zuerst, was zu tun ist.");
  return anlegen(z, { titel: e.titel, zustaendigId: e.person, projektId: e.projekt ?? roh.projektId ?? null, frist: e.frist });
}
