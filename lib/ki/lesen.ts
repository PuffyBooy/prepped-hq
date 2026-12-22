import "server-only";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { basisUrl } from "@/lib/auth";
import { db } from "@/lib/db";
import { kiAktion, kiVerbindung, konto, rolle, rolleRecht } from "@/lib/db/schema";
import type { AktionZeile, EntwurfZeile, KiSeitenDaten, OwnerDaten, RechteZeile, RolleZeile, TeamZeile, VerbindungZeile } from "@/lib/ki-typen";
import { pruefe, type Zugriff } from "@/lib/rechte";
import { erlaubteKisLesen, kiRechteFuerRollen, personLesen, werDarfLesen } from "./einstellungen";
import { verbindenVerboten } from "./oauth";
import { darfVerbinden, istKi, istKiStufe, KI_BEREICHE, KI_NAME, kiBereich, kiStufeFuer, kleinere, standardKiStufe, type KiArt, type KiStufe } from "./regeln";
import { nutzlastLesen } from "./schreiben";
import { autoStufeVon, autoStufenLesen, pauseLesen } from "./automatik";
import { AUTO_AKTIONEN } from "./automatik-regeln";
import { rueckschrittLesen } from "./rueckgaengig";
import { wirksameStufe, type Stufe } from "@/lib/rechte-regeln";

/** Daten der Seite „KI verbinden“. Recht „KI verbinden“ (lesen); der Bereich Owner (Team, Rechte, Protokoll) nur für den Owner. */

const kiArt = (x: string): KiArt => (istKi(x) ? x : "andere");

function inhaltVon(json: string | null): string {
  const n = nutzlastLesen(json);
  if (!n) return "";
  if (n.art === "aufgabe") return [n.titel, n.beschreibung && `Beschreibung: ${n.beschreibung}`, n.zustaendigName && `Zuständig: ${n.zustaendigName}`, n.frist && `Frist: ${n.frist}`, `Priorität: ${n.prio}`].filter(Boolean).join("\n");
  if (n.art === "social") return [n.titel, `Format: ${n.format}`, n.kanaele.length ? `Kanäle: ${n.kanaele.join(", ")}` : "", n.text].filter(Boolean).join("\n");
  if (n.art === "werkzeug") return n.anzeige ?? `${n.name}\n${JSON.stringify(n.args, null, 1).slice(0, 1500)}`;
  if (n.art === "chat") return `Nachricht an #${n.kanalName}:\n${n.text}`;
  return `Antwort zu „${n.betreff}“:\n${n.text}`;
}

const aktionZeile = (a: typeof kiAktion.$inferSelect, name: string): AktionZeile => ({
  id: a.id, zeit: a.erstelltAm.toISOString(), kontoId: a.kontoId, person: name, ki: kiArt(a.ki), werkzeug: a.werkzeug, was: a.was, ziel: a.ziel, status: a.status, art: a.art, braucht: a.brauchtBestaetigung,
  rueckgaengig: a.status === "erledigt" && a.art === "schreiben" && rueckschrittLesen(a.payloadJson) !== null,
});

export async function kiSeite(z: Zugriff, jetzt: Date = new Date()): Promise<KiSeitenDaten> {
  pruefe(z, "ki", "lesen");
  const url = `${basisUrl()}/mcp`;

  // Meine Verbindungen
  const vs = await db().select().from(kiVerbindung).where(and(eq(kiVerbindung.kontoId, z.konto.id), isNull(kiVerbindung.getrenntAm))).orderBy(desc(kiVerbindung.erstelltAm));
  const meine: VerbindungZeile[] = [];
  for (const v of vs) {
    const [letzte] = await db().select({ was: kiAktion.was }).from(kiAktion).where(eq(kiAktion.verbindungId, v.id)).orderBy(desc(kiAktion.erstelltAm)).limit(1);
    const ki = kiArt(v.ki);
    meine.push({ id: v.id, ki, name: v.name, seit: v.erstelltAm.toISOString(), zuletzt: v.zuletzt?.toISOString() ?? null, letzteAktion: letzte?.was ?? null, gesperrt: v.gesperrt, pausiert: v.gesperrt ? "gesperrt" : await verbindenVerboten(z, ki) });
  }

  // Offene Entwürfe: meine, der Owner sieht alle
  const offeneZeilen = await db()
    .select({ a: kiAktion, name: konto.name })
    .from(kiAktion)
    .innerJoin(konto, eq(konto.id, kiAktion.kontoId))
    .where(and(eq(kiAktion.status, "offen"), eq(kiAktion.art, "entwurf"), z.istOwner ? sql`true` : eq(kiAktion.kontoId, z.konto.id)))
    .orderBy(desc(kiAktion.erstelltAm))
    .limit(50);
  const offen: EntwurfZeile[] = offeneZeilen.map(({ a, name }) => ({ id: a.id, person: name, ki: kiArt(a.ki), was: a.was, ziel: a.ziel, inhalt: inhaltVon(a.payloadJson), zeit: a.erstelltAm.toISOString(), eigener: a.kontoId === z.konto.id }));

  // „Was meine KI darf“: was die Rolle und der Owner erlauben (kann…) und was ich davon angelassen habe (…An)
  const person = await personLesen(z.konto.id);
  const kiRolle = z.konto.rolleId ? (await kiRechteFuerRollen([z.konto.rolleId])).get(z.konto.rolleId) ?? {} : {};
  const rechte: RechteZeile[] = KI_BEREICHE.map((b) => {
    const ohne = kiStufeFuer({ bereich: b.bereich, rolleSchluessel: z.konto.rolleSchluessel, rolleStufe: wirksameStufe(z.lage, b.bereich), kiRecht: kiRolle[b.bereich], aus: [] });
    return {
      bereich: b.bereich, name: b.name, lesenInfo: b.lesenInfo, entwurfInfo: b.entwurfInfo, gibtEntwurf: b.entwurf,
      kannLesen: ohne !== "keins", kannEntwurf: ohne === "entwurf",
      lesenAn: ohne !== "keins" && !person.aus.includes(`${b.bereich}:lesen`), entwurfAn: ohne === "entwurf" && !person.aus.includes(`${b.bereich}:entwurf`),
    };
  });

  const eigene = await db().select().from(kiAktion).where(eq(kiAktion.kontoId, z.konto.id)).orderBy(desc(kiAktion.erstelltAm)).limit(15);
  const meinProtokoll = eigene.map((a) => aktionZeile(a, z.konto.name));

  const stufen = await autoStufenLesen(z.konto.id);
  const auto = AUTO_AKTIONEN.filter((a) => !(kiBereich(a.bereich)?.nurOwner && !z.istOwner)).map((a) => {
    const ohne = kiStufeFuer({ bereich: a.bereich, rolleSchluessel: z.konto.rolleSchluessel, rolleStufe: wirksameStufe(z.lage, a.bereich), kiRecht: kiRolle[a.bereich], aus: person.aus });
    const nurFragen = a.nurFragen === true;
    const eigenwahl = a.eigenwahl === true;
    // Bestätigungspflichtige Aktionen zeigen nie „automatisch“, auch wenn es irgendwann so gespeichert wurde
    const gespeichert = autoStufeVon(stufen, a.werkzeug);
    return { werkzeug: a.werkzeug, name: a.name, info: a.info, stufe: nurFragen && gespeichert === "auto" ? "fragen" as const : gespeichert, moeglich: ohne === "entwurf", nurFragen, eigenwahl };
  });
  const verboten = await verbindenVerboten(z, "claude").catch(() => null);
  return {
    url, befehl: `claude mcp add --transport http hq ${url}`,
    satz: offen.length > 0 ? `${offen.length === 1 ? "Ein Entwurf deiner KI wartet" : `${offen.length} Entwürfe deiner KI warten`} auf deine Bestätigung.` : meine.length > 0 ? "Deine KI ist verbunden. Sie liest und legt Entwürfe an, gesendet wird nichts ohne dich." : "Verbinde Claude, ChatGPT oder eine andere KI mit deinem HQ-Konto. Sie arbeitet mit genau deinen Rechten.",
    istOwner: z.istOwner, verbindenVerboten: verboten, meine, offen, rechte, meinProtokoll, auto, pause: await pauseLesen(),
    owner: z.istOwner ? await ownerDaten(z, jetzt, offen.length) : null,
  };
}

async function ownerDaten(z: Zugriff, jetzt: Date, offeneInsgesamt: number): Promise<OwnerDaten> {
  const wer = await werDarfLesen();
  const erlaubt = await erlaubteKisLesen();
  const woche = new Date(jetzt.getTime() - 7 * 86_400_000);

  const konten = await db().select({ id: konto.id, name: konto.name, farbe: konto.farbe, status: konto.status, rolleName: rolle.name, rolleSchluessel: rolle.schluessel }).from(konto).leftJoin(rolle, eq(rolle.id, konto.rolleId)).orderBy(konto.name);
  const verbindungen = await db().select().from(kiVerbindung).where(isNull(kiVerbindung.getrenntAm));
  const woechentlich = await db().select({ kontoId: kiAktion.kontoId, n: sql<number>`count(*)::int` }).from(kiAktion).where(gt(kiAktion.erstelltAm, woche)).groupBy(kiAktion.kontoId);
  const zahlen = new Map(woechentlich.map((w) => [w.kontoId, w.n]));
  const team: TeamZeile[] = [];
  for (const k of konten.filter((x) => x.status === "aktiv")) {
    const eigene = verbindungen.filter((v) => v.kontoId === k.id);
    const p = await personLesen(k.id);
    const extern = k.rolleSchluessel === "extern";
    const istOwnerKonto = k.rolleSchluessel === "owner";
    let status: TeamZeile["status"];
    if (p.entzogen) status = "entzogen";
    else if (!darfVerbinden(wer, extern, istOwnerKonto)) status = "nicht erlaubt";
    else if (eigene.length === 0) status = "nicht verbunden";
    else status = eigene.some((v) => !v.gesperrt && erlaubt.includes(kiArt(v.ki))) ? "verbunden" : "pausiert";
    const zuletzt = eigene.map((v) => v.zuletzt?.getTime() ?? 0).sort((a, b) => b - a)[0];
    team.push({ kontoId: k.id, name: k.name, farbe: k.farbe, rolle: k.rolleName ?? "ohne Rolle", status, kis: eigene.map((v) => KI_NAME[kiArt(v.ki)]), zuletzt: zuletzt ? new Date(zuletzt).toISOString() : null, aktionenWoche: zahlen.get(k.id) ?? 0, ich: k.id === z.konto.id });
  }

  // Rechte je Rolle: was die Rolle selbst im HQ darf (Obergrenze), was der Owner für KIs eingestellt hat
  const rollen = await db().select().from(rolle).orderBy(rolle.name);
  const kiRechte = await kiRechteFuerRollen(rollen.map((r) => r.id));
  const rr = await db().select().from(rolleRecht);
  const rolleStufen = new Map<string, Partial<Record<string, Stufe>>>();
  for (const r of rr) {
    const m = rolleStufen.get(r.rolleId) ?? {};
    if (r.stufe === "voll" || r.stufe === "lesen" || r.stufe === "keins") m[r.bereich] = r.stufe;
    rolleStufen.set(r.rolleId, m);
  }
  const reihenfolge = ["owner", "admin", "entwicklung", "social", "support", "extern", "lesen"];
  const sortiert = [...rollen].sort((a, b) => (reihenfolge.indexOf(a.schluessel ?? "~") + 100 * Number(a.schluessel === null)) - (reihenfolge.indexOf(b.schluessel ?? "~") + 100 * Number(b.schluessel === null)));
  const zeilen: RolleZeile[] = sortiert.map((r) => {
    const zellen: RolleZeile["zellen"] = {};
    for (const b of KI_BEREICHE) {
      const rolleStufe: Stufe = r.schluessel === "owner" ? "voll" : rolleStufen.get(r.id)?.[b.bereich] ?? "keins";
      const stufe = kiStufeFuer({ bereich: b.bereich, rolleSchluessel: r.schluessel, rolleStufe, kiRecht: kiRechte.get(r.id)?.[b.bereich], aus: [] });
      const max = b.nurOwner && r.schluessel !== "owner" ? "keins" : kleinere(standardKiStufe(null, rolleStufe, b.bereich), b.entwurf ? "entwurf" : "lesen");
      zellen[b.bereich] = { stufe: istKiStufe(stufe) ? stufe : "keins", max };
    }
    return { id: r.id, name: r.name, zellen };
  });

  const prot = await db().select({ a: kiAktion, name: konto.name }).from(kiAktion).innerJoin(konto, eq(konto.id, kiAktion.kontoId)).orderBy(desc(kiAktion.erstelltAm)).limit(200);
  return { wer, erlaubt, team, rollen: zeilen, protokoll: prot.map(({ a, name }) => aktionZeile(a, name)), offeneInsgesamt };
}

export type { KiStufe };
