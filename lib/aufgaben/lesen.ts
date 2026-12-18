import "server-only";
import { aliasedTable, and, asc, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { wienerTag } from "@/lib/datum";
import type { AufgabeDetail, AufgabeKarte, HerkunftChat, ListeDaten, ProjektZeile } from "@/lib/aufgaben-typen";
import { istPrio, istStatus, type Prio, type Status } from "@/lib/aufgaben-regeln";
import { db } from "@/lib/db";
import { aufgabe, aufgabeGesehen, aufgabeKommentar, konto, kanal, kanalMitglied, nachricht, projekt } from "@/lib/db/schema";
import { istExtern } from "@/lib/chat/zugriff";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { aufgabeZugang, personenMitAufgaben, sichtbar } from "./zugriff";

/** Erledigtes bleibt so lange im Board (danach nur noch über „Alle“ und die Suche) */
const ERLEDIGT_TAGE = 14;

const zustaendig = aliasedTable(konto, "zustaendig");
const aenderer = aliasedTable(konto, "aenderer");

const spalten = (ich: string) => ({
  id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, status: aufgabe.status, prio: aufgabe.prio, frist: aufgabe.frist,
  zustaendigId: aufgabe.zustaendigId, zustaendigName: zustaendig.name, zustaendigFarbe: zustaendig.farbe,
  projektId: aufgabe.projektId, projektName: projekt.name, letzteAenderung: aufgabe.letzteAenderung, geaendertVonName: aenderer.name,
  geaendertVon: aufgabe.geaendertVon, geaendertAm: aufgabe.geaendertAm, gesehenAm: aufgabeGesehen.gesehenAm,
  kommentare: sql<number>`(select count(*)::int from aufgabe_kommentar c where c.aufgabe_id = ${aufgabe.id} and c.system = false)`,
  unterGesamt: sql<number>`(select count(*)::int from aufgabe u where u.eltern_id = ${aufgabe.id})`,
  unterFertig: sql<number>`(select count(*)::int from aufgabe u where u.eltern_id = ${aufgabe.id} and u.status = 'erledigt')`,
  ich: sql<string>`${ich}`,
});

type Roh = {
  id: string; nummer: number; titel: string; status: string; prio: string; frist: string | null; zustaendigId: string | null;
  zustaendigName: string | null; zustaendigFarbe: string | null; projektId: string | null; projektName: string | null;
  letzteAenderung: string; geaendertVonName: string | null; geaendertVon: string | null; geaendertAm: Date; gesehenAm: Date | null;
  kommentare: number; unterGesamt: number; unterFertig: number; ich: string;
};

const status = (s: string): Status => (istStatus(s) ? s : "eingang");
const prio = (p: string): Prio => (istPrio(p) ? p : "mittel");

/** „Neu für dich“: mir zugewiesen, von jemand anderem angelegt oder geändert, seit meinem letzten Ansehen */
function karte(r: Roh): AufgabeKarte {
  const neu = r.zustaendigId === r.ich && r.geaendertVon !== r.ich && (r.gesehenAm === null || r.gesehenAm.getTime() < r.geaendertAm.getTime());
  return {
    id: r.id, nummer: r.nummer, titel: r.titel, status: status(r.status), prio: prio(r.prio), frist: r.frist,
    zustaendigId: r.zustaendigId, zustaendigName: r.zustaendigName, zustaendigFarbe: r.zustaendigFarbe,
    projektId: r.projektId, projektName: r.projektName, kommentare: r.kommentare, unterGesamt: r.unterGesamt, unterFertig: r.unterFertig,
    neu, letzteAenderung: r.letzteAenderung, geaendertVonName: r.geaendertVonName,
  };
}

function basis(z: Zugriff) {
  return db()
    .select(spalten(z.konto.id))
    .from(aufgabe)
    .leftJoin(zustaendig, eq(aufgabe.zustaendigId, zustaendig.id))
    .leftJoin(aenderer, eq(aufgabe.geaendertVon, aenderer.id))
    .leftJoin(projekt, eq(aufgabe.projektId, projekt.id))
    .leftJoin(aufgabeGesehen, and(eq(aufgabeGesehen.aufgabeId, aufgabe.id), eq(aufgabeGesehen.kontoId, z.konto.id)));
}

/** Alles für die Aufgaben-Seite: Aufgaben (ohne Unteraufgaben), Projekte, Personen, Rechte der Person */
export async function listeLesen(z: Zugriff, jetzt: Date = new Date()): Promise<ListeDaten> {
  pruefe(z, "aufgaben", "lesen");
  const grenze = new Date(jetzt.getTime() - ERLEDIGT_TAGE * 24 * 60 * 60 * 1000);
  const zeilen = await basis(z)
    .where(and(
      sql`aufgabe.eltern_id is null`,
      sichtbar(z),
      // Drizzle-Operatoren statt rohem SQL: Ein Date als Parameter in sql`…` nimmt postgres-js nicht an
      or(ne(aufgabe.status, "erledigt"), isNull(aufgabe.erledigtAm), gt(aufgabe.erledigtAm, grenze)),
    ))
    .orderBy(desc(aufgabe.nummer))
    .limit(500);
  const aufgaben = zeilen.map(karte);

  let projekte: ProjektZeile[] = [];
  let personen: ListeDaten["personen"] = [];
  if (!istExtern(z)) {
    const ps = await db().select({ id: projekt.id, name: projekt.name }).from(projekt).where(eq(projekt.status, "aktiv")).orderBy(asc(projekt.name));
    projekte = ps.map((p) => ({ id: p.id, name: p.name, offen: aufgaben.filter((a) => a.projektId === p.id && a.status !== "erledigt").length }));
    personen = await personenMitAufgaben(jetzt);
  }
  const schreiben = darf(z, "aufgaben", "schreiben");
  return { heute: wienerTag(jetzt), ich: z.konto.id, aufgaben, projekte, personen, darfAendern: schreiben && !istExtern(z), darfSchreiben: schreiben };
}

/** Herkunft „aus einer Chat-Nachricht“: Name und Link nur, wenn die Person im Kanal Mitglied ist (sonst weder noch) */
async function herkunftLesen(z: Zugriff, a: { quelle: string; quelleId: string | null; kanalId: string | null }): Promise<HerkunftChat | null> {
  if (a.quelle !== "chat" || !a.quelleId || !a.kanalId) return null;
  const [n] = await db().select({ id: nachricht.id, elternId: nachricht.elternId, kanalId: nachricht.kanalId, geloescht: nachricht.geloeschtAm }).from(nachricht).where(eq(nachricht.id, a.quelleId));
  if (!n) return { kanalId: a.kanalId, kanalName: null, nachrichtId: a.quelleId, elternId: null, darfOeffnen: false };
  const [m] = await db()
    .select({ name: kanal.name, art: kanal.art })
    .from(kanalMitglied)
    .innerJoin(kanal, eq(kanalMitglied.kanalId, kanal.id))
    .where(and(eq(kanalMitglied.kanalId, n.kanalId), eq(kanalMitglied.kontoId, z.konto.id)));
  // Das Recht „Chat“ gehört dazu: Ohne es führt der Link nur zu „Kein Zugriff“
  const darfOeffnen = Boolean(m) && darf(z, "chat", "lesen") && !n.geloescht;
  return { kanalId: n.kanalId, kanalName: m ? (m.art === "dm" ? "Direktnachricht" : `#${m.name ?? ""}`) : null, nachrichtId: n.id, elternId: n.elternId, darfOeffnen };
}

export async function detailLesen(z: Zugriff, id: string): Promise<AufgabeDetail> {
  const zug = await aufgabeZugang(z, id);
  const [r] = await basis(z).where(eq(aufgabe.id, id));
  if (!r) throw new Error("Aufgabe nicht gefunden.");
  const [ersteller] = zug.zeile.erstelltVon ? await db().select({ name: konto.name }).from(konto).where(eq(konto.id, zug.zeile.erstelltVon)) : [];
  const unter = await db()
    .select({ id: aufgabe.id, nummer: aufgabe.nummer, titel: aufgabe.titel, status: aufgabe.status })
    .from(aufgabe)
    .where(and(eq(aufgabe.elternId, id), sichtbar(z)))
    .orderBy(asc(aufgabe.nummer));
  const verlauf = await db()
    .select({ id: aufgabeKommentar.id, text: aufgabeKommentar.text, system: aufgabeKommentar.system, am: aufgabeKommentar.erstelltAm, autorName: konto.name, autorFarbe: konto.farbe })
    .from(aufgabeKommentar)
    .leftJoin(konto, eq(aufgabeKommentar.autorId, konto.id))
    .where(eq(aufgabeKommentar.aufgabeId, id))
    .orderBy(asc(aufgabeKommentar.erstelltAm));
  return {
    ...karte(r),
    beschreibung: zug.zeile.beschreibung,
    quelle: zug.zeile.quelle,
    herkunft: await herkunftLesen(z, zug.zeile),
    erstelltVonName: ersteller?.name ?? null,
    erstelltAm: zug.zeile.erstelltAm.toISOString(),
    unter: unter.map((u) => ({ id: u.id, nummer: u.nummer, titel: u.titel, status: status(u.status) })),
    verlauf: verlauf.map((v) => ({ id: v.id, autorName: v.autorName, autorFarbe: v.autorFarbe, text: v.text, system: v.system, am: v.am.toISOString() })),
    darfAendern: zug.darfAendern,
    darfSchreiben: zug.darfSchreiben,
    istUnteraufgabe: zug.zeile.elternId !== null,
  };
}

/** Ansehen = „Neu für dich“ löschen (nur die eigene Markierung) */
export async function alsGesehenMarkieren(z: Zugriff, id: string): Promise<void> {
  await aufgabeZugang(z, id);
  await db()
    .insert(aufgabeGesehen)
    .values({ aufgabeId: id, kontoId: z.konto.id })
    .onConflictDoUpdate({ target: [aufgabeGesehen.aufgabeId, aufgabeGesehen.kontoId], set: { gesehenAm: sql`now()` } });
}

/** „Alle als gelesen“ bei „Neu für dich“ */
export async function alleAlsGesehenMarkieren(z: Zugriff): Promise<void> {
  pruefe(z, "aufgaben", "lesen");
  const liste = await listeLesen(z);
  for (const a of liste.aufgaben.filter((x) => x.neu)) await alsGesehenMarkieren(z, a.id);
}

