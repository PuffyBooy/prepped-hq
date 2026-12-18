import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { aenderungsText, MAX_TITEL, type Prio, type Status } from "@/lib/aufgaben-regeln";
import { db } from "@/lib/db";
import { aufgabe, aufgabeGesehen, aufgabeKommentar, projekt } from "@/lib/db/schema";
import { Eingabefehler } from "@/lib/team/fehler";
import { KeinZugriffFehler, pruefe, type Zugriff } from "@/lib/rechte";
import { aufgabeMelden, aufgabeZugang, personenMitAufgaben } from "./zugriff";

/**
 * Aufgaben anlegen, Status ändern, kommentieren. Jede Funktion prüft zuerst `aufgabeZugang` (Recht „Aufgaben“,
 * Sichtbarkeit). Felder ändern darf nur, wer „Aufgaben“ voll hat und nicht extern ist (lib/aufgaben/aendern.ts); Status
 * ändern und kommentieren darf auch ein Externer, dem die Aufgabe zugewiesen ist. Jede Änderung schreibt einen Satz in den
 * Verlauf („hat den Status geändert: Eingang → Geplant“).
 */

export const NUR_INTERN = "Das darf nur, wer Aufgaben bearbeiten darf. Du darfst den Status ändern und kommentieren.";

export async function verlaufSchreiben(aufgabeId: string, autorId: string | null, text: string): Promise<void> {
  await db().insert(aufgabeKommentar).values({ aufgabeId, autorId, text, system: true });
}

/**
 * Markiert die Änderung für „Neu für dich“ (wer es selbst war, sieht es nicht als neu) und meldet sie in Echtzeit.
 * Zeiten setzt die Datenbank selbst (`now()`): „geändert am“ wird mit „gesehen am“ verglichen, und zwei Uhren (App und
 * Datenbank) dürfen nie gegeneinander verglichen werden (die Uhr der Datenbank geht im Container manchmal anders).
 */
export async function geaendert(z: Zugriff, id: string, satz: string, zusaetzlich: Partial<Omit<typeof aufgabe.$inferInsert, "erledigtAm">> & { erledigtAm?: Date | SQL | null } = {}, auch: (string | null)[] = []): Promise<void> {
  const [alt] = await db().select({ zustaendigId: aufgabe.zustaendigId }).from(aufgabe).where(eq(aufgabe.id, id));
  await db().update(aufgabe).set({ ...zusaetzlich, geaendertVon: z.konto.id, geaendertAm: sql`now()`, letzteAenderung: satz }).where(eq(aufgabe.id, id));
  await aufgabeMelden(id, [alt?.zustaendigId ?? null, ...auch]);
}

export async function personPruefen(kontoId: string | null): Promise<{ id: string; name: string; extern: boolean } | null> {
  if (!kontoId) return null;
  const p = (await personenMitAufgaben()).find((x) => x.id === kontoId);
  if (!p) throw new Eingabefehler("Diese Person gibt es nicht oder sie hat keinen Zugang zu den Aufgaben.");
  return p;
}

export async function projektPruefen(projektId: string | null): Promise<{ id: string; name: string } | null> {
  if (!projektId) return null;
  const [p] = await db().select({ id: projekt.id, name: projekt.name }).from(projekt).where(and(eq(projekt.id, projektId), eq(projekt.status, "aktiv")));
  if (!p) throw new Eingabefehler("Dieses Projekt gibt es nicht.");
  return p;
}

/** Die Zuständige bekommt eine Benachrichtigung, wenn jemand anderes ihr etwas zuweist */
export async function zuweisungMelden(z: Zugriff, nummer: number, titel: string, kontoId: string | null, id: string): Promise<void> {
  if (!kontoId || kontoId === z.konto.id) return;
  const kurz = titel.length > 70 ? `${titel.slice(0, 69)}…` : titel;
  await benachrichtige(kontoId, { art: "aufgabe", text: `${z.konto.name} hat dir PRE-${nummer} zugewiesen: ${kurz}`, link: `/aufgaben?aufgabe=${id}` });
}

export type AnlegenEingabe = {
  titel: string; beschreibung?: string; zustaendigId?: string | null; projektId?: string | null; prio?: Prio; frist?: string | null;
  status?: Status; elternId?: string | null;
};

export async function anlegen(z: Zugriff, e: AnlegenEingabe, herkunft?: { kanalId: string; nachrichtId: string; satz: string }): Promise<{ id: string; nummer: number }> {
  pruefe(z, "aufgaben", "schreiben");
  if (z.konto.rolleSchluessel === "extern") throw new KeinZugriffFehler(NUR_INTERN);
  const titel = e.titel.trim().replace(/\s+/g, " ");
  if (!titel) throw new Eingabefehler("Die Aufgabe braucht einen Titel.");
  if (titel.length > MAX_TITEL) throw new Eingabefehler(`Der Titel darf höchstens ${MAX_TITEL} Zeichen haben.`);
  const person = await personPruefen(e.zustaendigId ?? null);
  const proj = await projektPruefen(e.projektId ?? null);
  let elternKanal: string | null = null;
  if (e.elternId) {
    const eltern = (await aufgabeZugang(z, e.elternId)).zeile;
    if (eltern.elternId) throw new Eingabefehler("Eine Unteraufgabe kann keine eigenen Unteraufgaben haben.");
    elternKanal = eltern.kanalId;
  }
  const satz = herkunft?.satz ?? aenderungsText.angelegt();
  const [neu] = await db()
    .insert(aufgabe)
    .values({
      titel, beschreibung: e.beschreibung ?? "", zustaendigId: person?.id ?? null, projektId: proj?.id ?? null, prio: e.prio ?? "mittel",
      frist: e.frist ?? null, status: e.status ?? "eingang", elternId: e.elternId ?? null,
      kanalId: herkunft?.kanalId ?? elternKanal, quelle: herkunft ? "chat" : "manuell", quelleId: herkunft?.nachrichtId ?? null,
      erstelltVon: z.konto.id, geaendertVon: z.konto.id, letzteAenderung: satz,
    })
    .returning({ id: aufgabe.id, nummer: aufgabe.nummer });
  if (!neu) throw new Error("Aufgabe wurde nicht angelegt.");
  await verlaufSchreiben(neu.id, z.konto.id, satz);
  await zuweisungMelden(z, neu.nummer, titel, person?.id ?? null, neu.id);
  await aufgabeMelden(neu.id, [person?.id ?? null]);
  return neu;
}

export async function statusSetzen(z: Zugriff, id: string, nach: Status): Promise<{ von: Status }> {
  const zug = await aufgabeZugang(z, id);
  pruefe(z, "aufgaben", "schreiben");
  const von = zug.zeile.status as Status;
  if (von === nach) return { von };
  const satz = aenderungsText.status(von, nach);
  await verlaufSchreiben(id, z.konto.id, satz);
  await geaendert(z, id, satz, { status: nach, erledigtAm: nach === "erledigt" ? sql`now()` : null });
  return { von };
}

export async function kommentieren(z: Zugriff, id: string, text: string): Promise<void> {
  await aufgabeZugang(z, id);
  pruefe(z, "aufgaben", "schreiben");
  const t = text.trim();
  if (!t) throw new Eingabefehler("Der Kommentar darf nicht leer sein.");
  await db().insert(aufgabeKommentar).values({ aufgabeId: id, autorId: z.konto.id, text: t, system: false });
  await db().insert(aufgabeGesehen).values({ aufgabeId: id, kontoId: z.konto.id }).onConflictDoUpdate({ target: [aufgabeGesehen.aufgabeId, aufgabeGesehen.kontoId], set: { gesehenAm: sql`now()` } });
  await geaendert(z, id, "hat kommentiert");
}

