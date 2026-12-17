import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { rolle, rolleRecht } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { lageFuerRolle, nurOwner, rechteDerRolle, type Zugriff } from "@/lib/rechte";
import { BEREICHE, START_STUFE_EIGENE_ROLLE, sichtbareBereiche, type Bereich, type Stufe } from "@/lib/rechte-regeln";
import { ersteFehlermeldung, rechtSetzen, rolleAnlegen } from "@/lib/team-schemas";
import { Eingabefehler } from "./fehler";

/** Rollen und Rechte-Matrix. Ändern darf sie nur der Owner (Sonderrecht, nicht übertragbar). */

export type RolleZeile = { id: string; schluessel: string | null; name: string; eigen: boolean; gesperrt: boolean };

export async function alleRollen(): Promise<RolleZeile[]> {
  // feste Rollen zuerst (in der Reihenfolge der Anlage), danach eigene nach Name
  const zeilen = await db().select().from(rolle).orderBy(asc(rolle.eigen), asc(rolle.erstelltAm), asc(rolle.name));
  return zeilen.map((r) => ({ id: r.id, schluessel: r.schluessel, name: r.name, eigen: r.eigen, gesperrt: r.gesperrt }));
}

/** Matrix für die Oberfläche: je Rolle alle Bereiche mit Stufe */
export async function matrixLesen(): Promise<{ rollen: RolleZeile[]; stufen: Record<string, Partial<Record<string, Stufe>>> }> {
  const rollen = await alleRollen();
  const stufen: Record<string, Partial<Record<string, Stufe>>> = {};
  for (const r of rollen) stufen[r.id] = await rechteDerRolle(r.id);
  return { rollen, stufen };
}

/** Eine Zelle der Matrix ändern (Voll → Lesen → Kein Zugriff). Der Owner ist gesperrt. */
export async function rechtAendern(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const p = rechtSetzen.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const [r] = await db().select().from(rolle).where(eq(rolle.id, p.data.rolleId));
  if (!r) throw new Eingabefehler("Diese Rolle gibt es nicht.");
  if (r.gesperrt) throw new Eingabefehler("Die Rechte des Owners sind gesperrt.");
  const alt = (await rechteDerRolle(r.id))[p.data.bereich] ?? "keins";
  if (alt === p.data.stufe) return;
  await db()
    .insert(rolleRecht)
    .values({ rolleId: r.id, bereich: p.data.bereich, stufe: p.data.stufe })
    .onConflictDoUpdate({ target: [rolleRecht.rolleId, rolleRecht.bereich], set: { stufe: p.data.stufe } });
  await protokolliere(z.akteur, `Recht „${p.data.bereich}“: ${alt} → ${p.data.stufe}`, `Rolle ${r.name}`, "recht");
}

/** Eigene Rolle anlegen; sie startet wie „Nur lesen“ (docs/SEITEN.md) */
export async function eigeneRolleAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string; name: string }> {
  nurOwner(z);
  const p = rolleAnlegen.safeParse(roh);
  if (!p.success) throw new Eingabefehler(ersteFehlermeldung(p.error));
  const [da] = await db().select({ id: rolle.id }).from(rolle).where(eq(rolle.name, p.data.name));
  if (da) throw new Eingabefehler("Eine Rolle mit diesem Namen gibt es schon.");
  const neu = await db().transaction(async (tx) => {
    const [r] = await tx.insert(rolle).values({ name: p.data.name, eigen: true }).returning({ id: rolle.id, name: rolle.name });
    if (!r) throw new Error("Rolle wurde nicht angelegt.");
    await tx.insert(rolleRecht).values(BEREICHE.map((b: Bereich) => ({ rolleId: r.id, bereich: b, stufe: START_STUFE_EIGENE_ROLLE(b) })));
    return r;
  });
  await protokolliere(z.akteur, "Eigene Rolle angelegt (Start: wie Nur lesen)", neu.name, "rolle");
  return neu;
}

/** „So sieht das Menü für diese Rolle aus“: welche Bereiche die Rolle sieht (ohne Einschränkung durch eine Einladung) */
export async function menueVorschau(rolleId: string): Promise<Bereich[]> {
  const lage = await lageFuerRolle(rolleId);
  return lage ? sichtbareBereiche(lage) : [];
}
