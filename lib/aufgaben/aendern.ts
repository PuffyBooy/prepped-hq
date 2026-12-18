import "server-only";
import { eq } from "drizzle-orm";
import { aenderungsText, MAX_BESCHREIBUNG, MAX_TITEL, type Prio } from "@/lib/aufgaben-regeln";
import { db } from "@/lib/db";
import { aufgabe, projekt } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { geaendert, NUR_INTERN, personPruefen, projektPruefen, verlaufSchreiben, zuweisungMelden } from "./schreiben";
import { aufgabeMelden, aufgabeZugang } from "./zugriff";

/** Felder einer Aufgabe ändern, löschen, Projekte verwalten. Nur wer „Aufgaben“ voll hat und nicht extern ist. */

export type Felder = { titel?: string; beschreibung?: string; zustaendigId?: string | null; projektId?: string | null; prio?: Prio; frist?: string | null };

export async function feldAendern(z: Zugriff, id: string, f: Felder): Promise<void> {
  const zug = await aufgabeZugang(z, id);
  if (!zug.darfAendern) throw new KeinZugriffFehler(NUR_INTERN);
  const a = zug.zeile;
  const saetze: string[] = [];
  const set: Partial<typeof aufgabe.$inferInsert> = {};
  if (f.titel !== undefined) {
    const t = f.titel.trim().replace(/\s+/g, " ");
    if (!t) throw new Eingabefehler("Die Aufgabe braucht einen Titel.");
    if (t.length > MAX_TITEL) throw new Eingabefehler(`Der Titel darf höchstens ${MAX_TITEL} Zeichen haben.`);
    if (t !== a.titel) {
      set.titel = t;
      saetze.push(aenderungsText.titel());
    }
  }
  if (f.beschreibung !== undefined && f.beschreibung !== a.beschreibung) {
    if (f.beschreibung.length > MAX_BESCHREIBUNG) throw new Eingabefehler(`Die Beschreibung darf höchstens ${MAX_BESCHREIBUNG} Zeichen haben.`);
    set.beschreibung = f.beschreibung;
    saetze.push(aenderungsText.beschreibung());
  }
  if (f.prio !== undefined && f.prio !== a.prio) {
    set.prio = f.prio;
    saetze.push(aenderungsText.prio(f.prio));
  }
  if (f.frist !== undefined && f.frist !== a.frist) {
    set.frist = f.frist;
    saetze.push(aenderungsText.frist(f.frist));
  }
  let neuePerson: string | null = null;
  if (f.zustaendigId !== undefined && f.zustaendigId !== a.zustaendigId) {
    const p = await personPruefen(f.zustaendigId);
    set.zustaendigId = p?.id ?? null;
    saetze.push(aenderungsText.zustaendig(p?.name ?? null));
    neuePerson = p?.id ?? null;
  }
  if (f.projektId !== undefined && f.projektId !== a.projektId) {
    const p = await projektPruefen(f.projektId);
    set.projektId = p?.id ?? null;
    saetze.push(aenderungsText.projekt(p?.name ?? null));
  }
  if (saetze.length === 0) return;
  for (const s of saetze) await verlaufSchreiben(id, z.konto.id, s);
  // Wer die Aufgabe neu bekommt, sieht sie unter „Neu für dich“; wer sie abgeben musste, wird über Echtzeit aktualisiert
  await geaendert(z, id, saetze[saetze.length - 1] ?? "", set, [neuePerson]);
  await zuweisungMelden(z, a.nummer, set.titel ?? a.titel, neuePerson, id);
}

/** Löschen: nur eigene Aufgaben (von mir angelegt) oder als Owner/Admin. Unteraufgaben und Verlauf gehen mit. */
export async function loeschen(z: Zugriff, id: string): Promise<void> {
  const zug = await aufgabeZugang(z, id);
  if (!zug.darfAendern) throw new KeinZugriffFehler(NUR_INTERN);
  const mod = z.istOwner || z.konto.rolleSchluessel === "admin";
  if (zug.zeile.erstelltVon !== z.konto.id && !mod) throw new KeinZugriffFehler("Du kannst nur Aufgaben löschen, die du selbst angelegt hast.");
  await db().delete(aufgabe).where(eq(aufgabe.id, id));
  await aufgabeMelden(id, [zug.zeile.zustaendigId]);
}

export async function projektAnlegen(z: Zugriff, name: string): Promise<{ id: string }> {
  pruefe(z, "aufgaben", "schreiben");
  if (z.konto.rolleSchluessel === "extern") throw new KeinZugriffFehler(NUR_INTERN);
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 2) throw new Eingabefehler("Der Name braucht mindestens 2 Zeichen.");
  if (n.length > 60) throw new Eingabefehler("Der Name darf höchstens 60 Zeichen haben.");
  try {
    const [neu] = await db().insert(projekt).values({ name: n }).returning({ id: projekt.id });
    if (!neu) throw new Error("Projekt wurde nicht angelegt.");
    return neu;
  } catch (fehler) {
    const text = fehler instanceof Error ? `${fehler.message} ${String((fehler as { cause?: unknown }).cause ?? "")}` : "";
    if (/unique|duplicate/i.test(text)) throw new Eingabefehler(`Ein Projekt „${n}“ gibt es schon.`);
    throw fehler;
  }
}
